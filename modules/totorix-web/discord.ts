/**
 * Posts changelog entries to Discord through a channel webhook. The webhook URL is a module setting (encrypted,
 * never shown again); the message is an embed with the entry as markdown and its images as attachments. The
 * message ID is stored so a later edit can update the same message instead of posting a new one.
 *
 * Call this only OUTSIDE open module transactions (settings and storage are core services).
 */
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { core, errors, type ModuleSettingDefinition, rowsOf, toIso } from '$lib/sdk/server';
import { buildMessage, htmlToDiscord, listToHtml, type MessageEntry } from './discord-markdown';
import { db } from './files';
import { type ChangelogInput, type ChangelogType, type ChangeSection, MODULE_ID } from './schemas';

const KEYS = {
	webhook: 'totorix-web.discordWebhookUrl',
	role: 'totorix-web.discordRoleId',
	storeUrl: 'totorix-web.storeUrl',
	logo: 'totorix-web.discordLogoUrl'
} as const;

const WEBHOOK_RE =
	/^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d+)\/([\w-]+)$/;

/** Discord shows at most 4 images as a gallery; webhook uploads stay well below Discord's file limit */
const GALLERY_MAX = 4;
const FILES_MAX_BYTES = 8 * 1024 * 1024;

export const discordSettings: ModuleSettingDefinition[] = [
	{
		key: KEYS.webhook,
		label: 'Discord-Webhook für den Changelog',
		description:
			'Kanal-Webhook aus Discord (Kanal bearbeiten → Integrationen → Webhooks → URL kopieren). Wird verschlüsselt gespeichert. Leer lassen schaltet das Senden ab.',
		schema: z
			.string()
			.trim()
			.max(300)
			.refine((v) => v === '' || WEBHOOK_RE.test(v), 'Muss eine Discord-Webhook-URL sein'),
		secret: true
	},
	{
		key: KEYS.role,
		label: 'Discord-Rolle anpingen (optional)',
		description:
			'ID der Rolle, die bei neuen Changelog-Nachrichten erwähnt wird (Rechtsklick auf die Rolle → „ID kopieren“, Entwicklermodus nötig). Leer: kein Ping.',
		schema: z
			.string()
			.trim()
			.refine((v) => v === '' || /^\d{15,25}$/.test(v), 'Nur die Zahlen-ID der Rolle')
	},
	{
		key: KEYS.storeUrl,
		label: 'Adresse des Stores',
		description: 'Basis für den Link „Im Changelog ansehen“ in der Discord-Nachricht.',
		schema: z
			.string()
			.trim()
			.url()
			.refine((v) => /^https?:\/\//.test(v), 'Muss mit https:// beginnen'),
		default: 'https://totorix.shop'
	},
	{
		key: KEYS.logo,
		label: 'Logo in Discord',
		description:
			'Öffentlich erreichbares Bild (PNG/JPG), erscheint als Absenderbild, neben „Totorix“ und oben rechts in der Nachricht. Leer: kein Logo.',
		schema: z
			.string()
			.trim()
			.max(500)
			.refine((v) => v === '' || /^https:\/\/\S+$/.test(v), 'Muss mit https:// beginnen'),
		default: 'https://totorix.shop/apple-touch-icon.png'
	}
];

async function config() {
	const s = await core.settings.getMany([KEYS.webhook, KEYS.role, KEYS.storeUrl, KEYS.logo]);
	const webhook = String(s[KEYS.webhook] ?? '').trim();
	const role = String(s[KEYS.role] ?? '').trim();
	const storeUrl = String(s[KEYS.storeUrl] || 'https://totorix.shop').replace(/\/+$/, '');
	const logoUrl = String(s[KEYS.logo] ?? '').trim();
	return { webhook, role, storeUrl, logoUrl };
}

export async function discordConfigured(): Promise<boolean> {
	return (await config()).webhook !== '';
}

interface Entry extends MessageEntry {
	id: string;
	published: boolean;
	messageId: string | null;
}

async function loadEntry(id: string): Promise<Entry> {
	const [r] = await db().transaction((tx) =>
		rowsOf(
			tx,
			sql`SELECT id, version, title, format, sections, content_html, type, released_at, published,
					discord_message_id
				FROM changelogs WHERE id = ${id}`
		)
	);
	if (!r) throw errors.notFound('Changelog-Eintrag nicht gefunden');
	return {
		id: String(r.id),
		version: String(r.version),
		title: String(r.title),
		format: r.format === 'list' ? 'list' : 'text',
		sections: Array.isArray(r.sections) ? (r.sections as ChangeSection[]) : [],
		contentHtml: String(r.content_html ?? ''),
		type: String(r.type) as ChangelogType,
		releasedAt: toIso(r.released_at as string | Date) ?? new Date().toISOString(),
		published: Boolean(r.published),
		messageId: r.discord_message_id ? String(r.discord_message_id) : null
	};
}

/** Image files of the entry (variant `full`), at most 4 and 8 MB together; missing files are skipped */
async function loadImages(
	entryId: string,
	ids: string[]
): Promise<{ name: string; bytes: Uint8Array }[]> {
	if (!ids.length) return [];
	const rows = await db().transaction((tx) =>
		rowsOf(
			tx,
			sql`SELECT id, full_path FROM images
				WHERE owner_type = 'changelog' AND owner_id = ${entryId}
				AND id IN (${sql.join(
					ids.map((i) => sql`${i}`),
					sql`, `
				)})`
		)
	);
	const paths = new Map(rows.map((r) => [String(r.id), String(r.full_path)]));
	const files: { name: string; bytes: Uint8Array }[] = [];
	let total = 0;
	const ctx = core.auth.systemContext('totorix-web-discord');
	for (const id of ids) {
		const path = paths.get(id);
		if (!path || files.length >= GALLERY_MAX) continue;
		try {
			const { stream } = await core.storage.downloadStream(ctx, { module: MODULE_ID, path });
			const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
			if (total + bytes.length > FILES_MAX_BYTES) break;
			total += bytes.length;
			files.push({ name: `bild-${files.length + 1}.webp`, bytes });
		} catch {
			// A missing file must not block the message; the text is what matters
		}
	}
	return files;
}

/** Discord error as a message for the editor (never the webhook URL) */
async function discordError(res: Response): Promise<Error> {
	const body = (await res.json().catch(() => null)) as { message?: string; code?: number } | null;
	if (res.status === 404 && body?.code === 10015) {
		return errors.badRequest(
			'Discord kennt den Webhook nicht mehr – bitte in den Einstellungen neu eintragen'
		);
	}
	if (res.status === 404 && body?.code === 10008) {
		return errors.conflict('Die Nachricht wurde in Discord gelöscht – bitte „Neu senden“ wählen');
	}
	if (res.status === 429) return errors.rateLimited('Discord bremst gerade – bitte kurz warten');
	const detail = body?.message ? `: ${body.message}` : '';
	return errors.unavailable(`Discord antwortete mit ${res.status}${detail}`);
}

export type SendMode = 'new' | 'update';

/**
 * Sends the entry to Discord. `update` edits the message sent before (no new ping); `new` always posts a new one.
 * Only published entries can be sent: the message links to the store's changelog.
 */
export async function sendChangelog(id: string, mode: SendMode) {
	const { webhook, role, storeUrl, logoUrl } = await config();
	if (!webhook) {
		throw errors.badRequest(
			'Kein Discord-Webhook eingetragen (Einstellungen → Module → Website & Store)'
		);
	}
	const entry = await loadEntry(id);
	if (!entry.published)
		throw errors.conflict('Nur veröffentlichte Einträge können gesendet werden');
	if (mode === 'update' && !entry.messageId) {
		throw errors.conflict('Der Eintrag wurde noch nicht an Discord gesendet');
	}

	const { imageIds } = htmlToDiscord(entry.contentHtml);
	const files = await loadImages(entry.id, imageIds);
	const payload = buildMessage(entry, {
		storeUrl,
		logoUrl,
		role,
		images: files.map((f) => f.name),
		mention: mode === 'new'
	});

	const form = new FormData();
	form.set('payload_json', JSON.stringify(payload));
	files.forEach((f, i) =>
		form.set(`files[${i}]`, new Blob([new Uint8Array(f.bytes)], { type: 'image/webp' }), f.name)
	);

	const target =
		mode === 'update' ? `${webhook}/messages/${entry.messageId}` : `${webhook}?wait=true`;
	let res: Response;
	try {
		res = await fetch(target, {
			method: mode === 'update' ? 'PATCH' : 'POST',
			body: form,
			signal: AbortSignal.timeout(20_000)
		});
	} catch {
		throw errors.unavailable('Discord ist nicht erreichbar');
	}
	if (!res.ok) throw await discordError(res);
	const message = (await res.json().catch(() => null)) as { id?: string } | null;
	const messageId = message?.id ?? entry.messageId;

	const [row] = await db().transaction((tx) =>
		rowsOf(
			tx,
			sql`UPDATE changelogs SET discord_message_id = ${messageId}, discord_sent_at = now()
				WHERE id = ${entry.id} RETURNING discord_sent_at`
		)
	);
	return {
		messageId,
		sentAt: toIso(row?.discord_sent_at as string | Date) ?? new Date().toISOString(),
		images: files.length
	};
}

/**
 * Preview of the message for the editor (unsaved state, no files sent): the payload as Discord would get it, plus
 * how many images would be attached.
 */
export async function previewChangelog(input: ChangelogInput) {
	const { role, storeUrl, logoUrl } = await config();
	const contentHtml = input.format === 'list' ? listToHtml(input.sections) : input.contentHtml;
	const images = Math.min(4, htmlToDiscord(contentHtml).imageIds.length);
	return buildMessage(
		{ ...input, contentHtml },
		{
			storeUrl,
			logoUrl,
			role,
			images: Array.from({ length: images }, (_, i) => `bild-${i + 1}.webp`),
			mention: true
		}
	);
}

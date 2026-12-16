/**
 * Endpoints of `totorix-web`.
 *
 * - Admin UI (session): blog, changelog, gameplay features with images; profiles and purchases read only.
 * - Store (API key of the store worker, scopes `totorix-web.website.read` and `totorix-web.purchases.write`):
 *   published content and images, recording purchases from the Tebex webhook, orders and rank detection.
 * - Import from Pocketbase (scope `totorix-web.data.import`).
 */
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import {
	type AnyApiEndpoint,
	core,
	defineEndpoint,
	errors,
	IMAGE_RATE_LIMIT,
	readFormData,
	type RequestContext,
	rowsOf,
	takeUpload
} from '$lib/sdk/server';
import {
	deleteEntry,
	imagesOf,
	listChangelogs,
	listFeatures,
	listPosts,
	loadPost,
	saveChangelog,
	saveFeature,
	savePost,
	toPost
} from './content';
import { discordConfigured, previewChangelog, sendChangelog } from './discord';
import { db, imageResponse, imagesById, removeImageFiles, storeImage } from './files';
import { runImport } from './import';
import {
	changelogInput,
	discordSendInput,
	featureInput,
	IMAGE_OWNER_TYPES,
	IMAGE_TYPES,
	type ImageInfo,
	type ImageOwnerType,
	imageParams,
	idParams,
	importInput,
	listQuery,
	MAX_IMAGE_BYTES,
	PERM,
	postInput,
	purchaseInput,
	reverseInput,
	txnParams,
	uuidParams
} from './schemas';
import {
	getOrder,
	listProfiles,
	listPurchases,
	paidProducts,
	recordPurchase,
	reversePurchase
} from './store';

const tags = ['Modul: totorix-web'];
const KEY_HINT =
	'Nur für den Server des Stores (API-Key nie im Browser ausliefern); Antworten dort zwischenspeichern.';
const WEBSITE_LIMIT = { limit: 600, windowSec: 60 };

const audit = (ctx: RequestContext, action: string, target?: string) =>
	core.audit.logFromContext(ctx, `totorix-web.${action}`, target ? { target } : {});

/** Images without an entry (upload for a new entry that was never saved) are removed after a day */
async function removeOrphanImages(): Promise<void> {
	const paths = await db().transaction(async (tx) => {
		const rows = await rowsOf(
			tx,
			sql`DELETE FROM images WHERE owner_id IS NULL AND legacy_key IS NULL
				AND created_at < now() - interval '1 day' RETURNING card_path, full_path`
		);
		return rows.flatMap((r) => [String(r.card_path), String(r.full_path)]);
	});
	await removeImageFiles(paths);
}

async function uploadImage(request: Request, field: 'admin' | 'import'): Promise<ImageInfo> {
	const form = await readFormData(request);
	const file = await takeUpload(form, {
		maxBytes: MAX_IMAGE_BYTES,
		allowedTypes: IMAGE_TYPES,
		typesLabel: 'JPEG, PNG, WebP, AVIF oder GIF',
		detectMissingType: true,
		sniff: false
	});
	const text = (key: string, max: number): string | null => {
		const v = form.get(key);
		if (v == null || v === '') return null;
		if (typeof v !== 'string' || v.length > max) throw errors.badRequest(`Feld "${key}" ungültig`);
		return v;
	};
	const alt = text('alt', 300);
	if (field === 'import') {
		const legacyKey = text('legacyKey', 200);
		if (!legacyKey) throw errors.badRequest('Feld "legacyKey" fehlt');
		return storeImage(file.bytes, { ownerType: null, ownerId: null, alt, legacyKey });
	}
	const ownerType = text('ownerType', 20) as ImageOwnerType | null;
	const ownerId = text('ownerId', 36);
	if (!ownerType || !IMAGE_OWNER_TYPES.includes(ownerType)) {
		throw errors.badRequest('Feld "ownerType" muss post, changelog oder feature sein');
	}
	if (ownerId && !z.string().uuid().safeParse(ownerId).success) {
		throw errors.badRequest('Feld "ownerId" ist keine ID');
	}
	await removeOrphanImages();
	// New entries have no id yet: the image stays without owner until the entry is saved.
	return storeImage(file.bytes, { ownerType: ownerId ? ownerType : null, ownerId, alt });
}

// --- Admin: content -------------------------------------------------------------------------------------------

const adminEndpoints: AnyApiEndpoint[] = [
	defineEndpoint({
		method: 'GET',
		path: '/posts',
		summary: 'Alle Blog-Beiträge (auch Entwürfe)',
		tags,
		permission: PERM.contentManage,
		handler: () => db().transaction((tx) => listPosts(tx, false))
	}),
	defineEndpoint({
		method: 'POST',
		path: '/posts',
		summary: 'Blog-Beitrag anlegen',
		tags,
		permission: PERM.contentManage,
		body: postInput,
		handler: async ({ ctx, body }) => {
			const post = await savePost(body, { id: null });
			await audit(ctx, 'post.created', post.id);
			return post;
		}
	}),
	defineEndpoint({
		method: 'GET',
		path: '/posts/:id',
		summary: 'Blog-Beitrag mit allen Bildern (Editor)',
		tags,
		permission: PERM.contentManage,
		params: idParams,
		handler: ({ params }) =>
			db().transaction(async (tx) => ({
				post: await loadPost(tx, params.id),
				images: await imagesOf(tx, 'post', params.id)
			}))
	}),
	defineEndpoint({
		method: 'PUT',
		path: '/posts/:id',
		summary: 'Blog-Beitrag speichern',
		tags,
		permission: PERM.contentManage,
		params: idParams,
		body: postInput,
		handler: async ({ ctx, params, body }) => {
			const post = await savePost(body, { id: params.id });
			await audit(ctx, 'post.updated', post.id);
			return post;
		}
	}),
	defineEndpoint({
		method: 'DELETE',
		path: '/posts/:id',
		summary: 'Blog-Beitrag mit Bildern löschen',
		tags,
		permission: PERM.contentManage,
		params: idParams,
		handler: async ({ ctx, params }) => {
			await deleteEntry('post', params.id);
			await audit(ctx, 'post.deleted', params.id);
			return { ok: true };
		}
	}),
	defineEndpoint({
		method: 'GET',
		path: '/changelogs',
		summary: 'Alle Changelog-Einträge (auch Entwürfe)',
		tags,
		permission: PERM.contentManage,
		handler: () => db().transaction((tx) => listChangelogs(tx, false))
	}),
	defineEndpoint({
		method: 'POST',
		path: '/changelogs',
		summary: 'Changelog-Eintrag anlegen',
		tags,
		permission: PERM.contentManage,
		body: changelogInput,
		handler: async ({ ctx, body }) => {
			const entry = await saveChangelog(body, { id: null });
			await audit(ctx, 'changelog.created', entry.id);
			return entry;
		}
	}),
	defineEndpoint({
		method: 'PUT',
		path: '/changelogs/:id',
		summary: 'Changelog-Eintrag speichern',
		tags,
		permission: PERM.contentManage,
		params: idParams,
		body: changelogInput,
		handler: async ({ ctx, params, body }) => {
			const entry = await saveChangelog(body, { id: params.id });
			await audit(ctx, 'changelog.updated', entry.id);
			return entry;
		}
	}),
	defineEndpoint({
		method: 'GET',
		path: '/discord',
		summary: 'Ob ein Discord-Webhook für den Changelog eingetragen ist',
		tags,
		permission: PERM.contentManage,
		handler: async () => ({ configured: await discordConfigured() })
	}),
	defineEndpoint({
		method: 'POST',
		path: '/changelogs/discord-preview',
		summary: 'Vorschau der Discord-Nachricht für einen (auch ungespeicherten) Changelog-Eintrag',
		tags,
		permission: PERM.contentManage,
		body: changelogInput,
		handler: ({ body }) => previewChangelog(body)
	}),
	defineEndpoint({
		method: 'POST',
		path: '/changelogs/:id/discord',
		summary: 'Changelog-Eintrag an Discord senden oder die gesendete Nachricht aktualisieren',
		description:
			'`new` sendet eine neue Nachricht (mit Rollen-Ping, falls eingestellt), `update` bearbeitet die zuletzt gesendete.',
		tags,
		permission: PERM.contentManage,
		rateLimit: { limit: 10, windowSec: 60 },
		params: idParams,
		body: discordSendInput,
		handler: async ({ ctx, params, body }) => {
			const result = await sendChangelog(params.id, body.mode);
			await core.audit.logFromContext(ctx, 'totorix-web.changelog.discord_sent', {
				target: params.id,
				metadata: { mode: body.mode, messageId: result.messageId }
			});
			return result;
		}
	}),
	defineEndpoint({
		method: 'DELETE',
		path: '/changelogs/:id',
		summary: 'Changelog-Eintrag mit Bildern löschen',
		tags,
		permission: PERM.contentManage,
		params: idParams,
		handler: async ({ ctx, params }) => {
			await deleteEntry('changelog', params.id);
			await audit(ctx, 'changelog.deleted', params.id);
			return { ok: true };
		}
	}),
	defineEndpoint({
		method: 'GET',
		path: '/features',
		summary: 'Alle Gameplay-Features (auch unveröffentlichte)',
		tags,
		permission: PERM.contentManage,
		handler: () => db().transaction((tx) => listFeatures(tx, false))
	}),
	defineEndpoint({
		method: 'POST',
		path: '/features',
		summary: 'Gameplay-Feature anlegen',
		tags,
		permission: PERM.contentManage,
		body: featureInput,
		handler: async ({ ctx, body }) => {
			const feature = await saveFeature(body, { id: null });
			await audit(ctx, 'feature.created', feature.id);
			return feature;
		}
	}),
	defineEndpoint({
		method: 'PUT',
		path: '/features/:id',
		summary: 'Gameplay-Feature speichern',
		tags,
		permission: PERM.contentManage,
		params: idParams,
		body: featureInput,
		handler: async ({ ctx, params, body }) => {
			const feature = await saveFeature(body, { id: params.id });
			await audit(ctx, 'feature.updated', feature.id);
			return feature;
		}
	}),
	defineEndpoint({
		method: 'DELETE',
		path: '/features/:id',
		summary: 'Gameplay-Feature mit Bild löschen',
		tags,
		permission: PERM.contentManage,
		params: idParams,
		handler: async ({ ctx, params }) => {
			await deleteEntry('feature', params.id);
			await audit(ctx, 'feature.deleted', params.id);
			return { ok: true };
		}
	}),
	defineEndpoint({
		method: 'POST',
		path: '/images',
		summary: 'Bild hochladen (multipart: file, ownerType, optional ownerId und alt)',
		description:
			'JPEG, PNG, WebP, AVIF oder GIF bis 25 MB. Metadaten werden entfernt, gespeichert werden WebP-Varianten ' +
			'(card 1000 px, full 1920 px). Ein Bild, das beim Speichern des Eintrags weder im Text noch als Titelbild ' +
			'vorkommt, wird gelöscht.',
		tags,
		permission: PERM.contentManage,
		rateLimit: { limit: 60, windowSec: 60 },
		handler: ({ request }) => uploadImage(request, 'admin')
	}),
	defineEndpoint({
		method: 'GET',
		path: '/images/:id/:variant',
		summary: 'Bilddatei (Editor)',
		tags,
		permission: PERM.contentManage,
		rateLimit: IMAGE_RATE_LIMIT,
		params: imageParams,
		handler: async ({ params }) => {
			const [r] = await db().transaction((tx) =>
				rowsOf(tx, sql`SELECT card_path, full_path FROM images WHERE id = ${params.id}`)
			);
			if (!r) throw errors.notFound('Bild nicht gefunden');
			return imageResponse(
				String(params.variant === 'card' ? r.card_path : r.full_path),
				'private, max-age=3600'
			);
		}
	}),

	// --- Admin: profiles and purchases ---------------------------------------------------------------------------
	defineEndpoint({
		method: 'GET',
		path: '/purchases',
		summary: 'Käufe (neueste zuerst; Suche nach Name, UUID oder Transaktion)',
		tags,
		permission: PERM.purchasesView,
		query: listQuery,
		handler: ({ query }) => listPurchases(query.q, query.limit, query.offset)
	}),
	defineEndpoint({
		method: 'GET',
		path: '/profiles',
		summary: 'Profile mit XP (Suche nach Name oder UUID)',
		tags,
		permission: PERM.purchasesView,
		query: listQuery,
		handler: ({ query }) => listProfiles(query.q, query.limit, query.offset)
	})
];

// --- Store: website content -----------------------------------------------------------------------------------

const websiteEndpoints: AnyApiEndpoint[] = [
	defineEndpoint({
		method: 'GET',
		path: '/website/posts',
		summary: 'Veröffentlichte Blog-Beiträge ohne Text (neueste zuerst)',
		description: KEY_HINT,
		tags,
		permission: PERM.websiteRead,
		rateLimit: WEBSITE_LIMIT,
		handler: async () =>
			(await db().transaction((tx) => listPosts(tx, true))).map(({ contentHtml: _, ...p }) => p)
	}),
	defineEndpoint({
		method: 'GET',
		path: '/website/posts/:slug',
		summary: 'Veröffentlichter Blog-Beitrag mit Text',
		description: `${KEY_HINT} Bilder im Text: <img data-image-id="…">, Datei über /website/images/:id/:variant.`,
		tags,
		permission: PERM.websiteRead,
		rateLimit: WEBSITE_LIMIT,
		params: z.object({ slug: z.string().max(80) }),
		handler: ({ params }) =>
			db().transaction(async (tx) => {
				const [r] = await rowsOf(
					tx,
					sql`SELECT * FROM posts WHERE slug = ${params.slug} AND published`
				);
				if (!r) throw errors.notFound('Beitrag nicht gefunden');
				const covers = await imagesById(tx, [String(r.cover_image_id ?? '')]);
				return toPost(r, covers.get(String(r.cover_image_id ?? '')) ?? null);
			})
	}),
	defineEndpoint({
		method: 'GET',
		path: '/website/changelogs',
		summary: 'Veröffentlichte Changelog-Einträge (neueste zuerst)',
		description: KEY_HINT,
		tags,
		permission: PERM.websiteRead,
		rateLimit: WEBSITE_LIMIT,
		handler: async () => {
			const entries = await db().transaction((tx) => listChangelogs(tx, true));
			return entries.map(({ discordSentAt: _sent, ...entry }) => entry);
		}
	}),
	defineEndpoint({
		method: 'GET',
		path: '/website/features',
		summary: 'Veröffentlichte Gameplay-Features (nach Reihenfolge)',
		description: KEY_HINT,
		tags,
		permission: PERM.websiteRead,
		rateLimit: WEBSITE_LIMIT,
		handler: () => db().transaction((tx) => listFeatures(tx, true))
	}),
	defineEndpoint({
		method: 'GET',
		path: '/website/images/:id/:variant',
		summary: 'Bilddatei eines veröffentlichten Eintrags (card 1000 px, full 1920 px, WebP)',
		description: `${KEY_HINT} Die Bild-ID ändert sich mit jedem neuen Bild, die Datei kann daher lange gecacht werden.`,
		tags,
		permission: PERM.websiteRead,
		rateLimit: IMAGE_RATE_LIMIT,
		params: imageParams,
		handler: async ({ params }) => {
			const [r] = await db().transaction((tx) =>
				rowsOf(
					tx,
					sql`SELECT i.card_path, i.full_path FROM images i
						LEFT JOIN posts p ON i.owner_type = 'post' AND p.id = i.owner_id
						LEFT JOIN changelogs c ON i.owner_type = 'changelog' AND c.id = i.owner_id
						LEFT JOIN features f ON i.owner_type = 'feature' AND f.id = i.owner_id
						WHERE i.id = ${params.id} AND (p.published OR c.published OR f.published)`
				)
			);
			if (!r) throw errors.notFound('Bild nicht gefunden');
			return imageResponse(
				String(params.variant === 'card' ? r.card_path : r.full_path),
				'public, max-age=86400'
			);
		}
	})
];

// --- Store: purchases -----------------------------------------------------------------------------------------

const storeEndpoints: AnyApiEndpoint[] = [
	defineEndpoint({
		method: 'POST',
		path: '/store/purchases',
		summary: 'Kauf erfassen (Tebex payment.completed); idempotent über die Transaktions-ID',
		description: `${KEY_HINT} XP berechnet der Store (10 pro Euro). Antwort: created oder duplicate.`,
		tags,
		permission: PERM.purchasesWrite,
		body: purchaseInput,
		handler: async ({ body }) => ({ result: await recordPurchase(body) })
	}),
	defineEndpoint({
		method: 'POST',
		path: '/store/purchases/:transactionId/reverse',
		summary: 'Kauf erstatten oder Rückbuchung verloren (XP werden abgezogen)',
		description: `${KEY_HINT} Antwort: reversed, already (schon zurückgenommen) oder unknown (Kauf nicht gespeichert).`,
		tags,
		permission: PERM.purchasesWrite,
		params: txnParams,
		body: reverseInput,
		handler: async ({ params, body }) => ({
			result: await reversePurchase(params.transactionId, body.status)
		})
	}),
	defineEndpoint({
		method: 'GET',
		path: '/store/purchases/:transactionId',
		summary: 'Bestellung mit Profil (Seite /complete); 404, solange der Webhook fehlt',
		description: KEY_HINT,
		tags,
		permission: PERM.purchasesWrite,
		params: txnParams,
		handler: async ({ params }) => {
			const order = await getOrder(params.transactionId);
			if (!order) throw errors.notFound('Kauf nicht gefunden');
			return order;
		}
	}),
	defineEndpoint({
		method: 'GET',
		path: '/store/profiles/:uuid/products',
		summary: 'Pakete aller bezahlten Käufe eines Spielers (Rang-Erkennung)',
		description: KEY_HINT,
		tags,
		permission: PERM.purchasesWrite,
		params: uuidParams,
		handler: async ({ params }) => ({ products: await paidProducts(params.uuid) })
	})
];

// --- Import from Pocketbase -----------------------------------------------------------------------------------

const importEndpoints: AnyApiEndpoint[] = [
	defineEndpoint({
		method: 'POST',
		path: '/import/images',
		summary:
			'Import: Bild hochladen (multipart: file, legacyKey, optional alt); gleicher legacyKey = gleiches Bild',
		tags,
		permission: PERM.dataImport,
		rateLimit: { limit: 300, windowSec: 60 },
		handler: ({ request }) => uploadImage(request, 'import')
	}),
	defineEndpoint({
		method: 'POST',
		path: '/import',
		summary: 'Import aus Pocketbase (wiederholbar; überschreibt mit den Pocketbase-Werten)',
		tags,
		permission: PERM.dataImport,
		body: importInput,
		handler: async ({ ctx, body }) => {
			const result = await runImport(body);
			await core.audit.logFromContext(ctx, 'totorix-web.data.imported', {
				metadata: { ...result }
			});
			return result;
		}
	})
];

// Order: first match wins (fixed paths before `:id`)
export const endpoints: AnyApiEndpoint[] = [
	...websiteEndpoints,
	...storeEndpoints,
	...importEndpoints,
	...adminEndpoints
];

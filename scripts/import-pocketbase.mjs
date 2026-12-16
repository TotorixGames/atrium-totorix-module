// Import of the former Pocketbase data of the Totorix store into the Atrium module `totorix-web`.
//
//   ATRIUM_IMPORT_KEY=epk_… node scripts/import-pocketbase.mjs --pb <pb_data> --url https://atrium.totorix.games
//
// <pb_data> is a copy of the Pocketbase data folder (data.db and storage/). Needs Node >= 22.5 (node:sqlite).
// The API key needs the scope `totorix-web.data.import`.
//
// Images: cover/thumbnail files and the base64 images inside the texts become images of the module
// (`<img data-image-id>`). The import can be repeated: same Pocketbase ids, Minecraft UUIDs, transaction ids and
// image keys update instead of creating copies. Pocketbase stays the source of truth until the store switches to
// Atrium – do not run the import after that, it would overwrite newer purchases and XP.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const arg = (name, fallback) => {
	const i = process.argv.indexOf(`--${name}`);
	return i > 0 ? process.argv[i + 1] : fallback;
};
const PB = arg('pb');
const URL_BASE = (arg('url', 'https://atrium.totorix.games') ?? '').replace(/\/$/, '');
const KEY = process.env.ATRIUM_IMPORT_KEY;
const DRY = process.argv.includes('--dry-run');
if (!PB || !KEY) {
	console.error(
		'Aufruf: ATRIUM_IMPORT_KEY=… node scripts/import-pocketbase.mjs --pb <pb_data> [--url …] [--dry-run]'
	);
	process.exit(2);
}
const API = `${URL_BASE}/api/v1/modules/totorix-web`;

const db = new DatabaseSync(join(PB, 'data.db'), { readOnly: true });
const all = (q) => db.prepare(q).all();
const collectionId = (name) =>
	db.prepare('SELECT id FROM _collections WHERE name = ?').get(name)?.id ??
	(() => {
		throw new Error(`Collection ${name} fehlt`);
	})();

/** Pocketbase date ('2026-11-23 05:17:25.000Z') → ISO; empty → null */
const iso = (v) => (v ? new Date(String(v).replace(' ', 'T')).toISOString() : null);

async function call(path, init) {
	const res = await fetch(`${API}${path}`, {
		...init,
		// Origin: SvelteKit blocks multipart POSTs from foreign origins (CSRF), even with an API key
		headers: { authorization: `Bearer ${KEY}`, origin: URL_BASE, ...(init?.headers ?? {}) }
	});
	const body = await res.json().catch(() => null);
	if (!res.ok) {
		throw new Error(
			`${init?.method ?? 'GET'} ${path}: ${res.status} ${JSON.stringify(body?.error ?? body)}`
		);
	}
	return body.data;
}

const MIME = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
	gif: 'image/gif',
	avif: 'image/avif'
};
let uploads = 0;

/** Uploads an image once per key; returns its id */
async function upload(bytes, type, legacyKey) {
	if (DRY) return `00000000-0000-4000-8000-${String(++uploads).padStart(12, '0')}`;
	const form = new FormData();
	form.set('file', new Blob([bytes], { type }), `${legacyKey.split(':').pop()}`);
	form.set('legacyKey', legacyKey);
	const image = await call('/import/images', { method: 'POST', body: form });
	uploads++;
	return image.id;
}

/** File field of a record (cover, thumbnail) → image id */
async function fileImage(collection, record, field) {
	const name = record[field];
	if (!name) return null;
	const path = join(PB, 'storage', collectionId(collection), record.id, name);
	if (!existsSync(path)) throw new Error(`Datei fehlt: ${path}`);
	const ext = name.split('.').pop().toLowerCase();
	return upload(
		readFileSync(path),
		MIME[ext] ?? 'application/octet-stream',
		`${collection}:${record.id}:${field}:${basename(name)}`
	);
}

/** Base64 images inside a text → `<img data-image-id>` */
async function inlineImages(collection, recordId, html) {
	let out = '';
	let last = 0;
	for (const m of (html ?? '').matchAll(/<img\b[^>]*>/gi)) {
		const tag = m[0];
		const src = /\bsrc="(data:image\/([a-z+]+);base64,([^"]+))"/i.exec(tag);
		out += html.slice(last, m.index);
		last = m.index + tag.length;
		if (!src) {
			console.warn(`  Bild ohne data-URL in ${collection}/${recordId} übersprungen`);
			continue;
		}
		const bytes = Buffer.from(src[3], 'base64');
		const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
		const alt = /\balt="([^"]*)"/i.exec(tag)?.[1] ?? '';
		const id = await upload(
			bytes,
			`image/${src[2].toLowerCase()}`,
			`${collection}:${recordId}:inline:${hash}`
		);
		out += `<img data-image-id="${id}" alt="${alt}">`;
	}
	return out + (html ?? '').slice(last);
}

console.log(
	`Pocketbase: ${PB}\nAtrium:     ${API}${DRY ? '  (Probelauf, nichts wird geschrieben)' : ''}`
);

const posts = [];
for (const r of all('SELECT * FROM posts ORDER BY created')) {
	posts.push({
		legacyId: r.id,
		title: r.title,
		slug: r.slug,
		excerpt: r.excerpt ?? '',
		contentHtml: await inlineImages('posts', r.id, r.content),
		coverImageId: await fileImage('posts', r, 'cover'),
		author: r.author ?? '',
		published: !!r.published,
		date: iso(r.created) ?? new Date().toISOString()
	});
}
const changelogs = [];
for (const r of all('SELECT * FROM changelogs ORDER BY released_at')) {
	changelogs.push({
		legacyId: r.id,
		version: r.version,
		title: r.title,
		contentHtml: await inlineImages('changelogs', r.id, r.content),
		type: r.type,
		releasedAt: iso(r.released_at),
		published: !!r.published
	});
}
const features = [];
for (const r of all('SELECT * FROM gameplay_features ORDER BY sort')) {
	features.push({
		legacyId: r.id,
		title: r.title,
		carouselText: r.carousel_text,
		detailHtml: await inlineImages('gameplay_features', r.id, r.detail_html),
		imageId: await fileImage('gameplay_features', r, 'thumbnail'),
		sort: Number(r.sort ?? 0),
		published: !!r.published
	});
}
const profiles = all('SELECT * FROM profiles ORDER BY created').map((r) => ({
	legacyId: r.id,
	uuid: r.uuid,
	name: r.name,
	xp: Number(r.xp ?? 0),
	createdAt: iso(r.created)
}));
const purchases = all('SELECT * FROM purchases ORDER BY created').map((r) => ({
	legacyId: r.id,
	profileLegacyId: r.profile,
	transactionId: r.transaction_id,
	status: r.status,
	amount: Number(r.amount ?? 0),
	currency: r.currency,
	xp: Number(r.xp ?? 0),
	products: JSON.parse(r.products || '[]').map((p) => ({
		id: Number(p.id),
		name: String(p.name),
		quantity: Math.max(1, Number(p.quantity ?? 1))
	})),
	paidAt: iso(r.paid_at),
	createdAt: iso(r.created)
}));

const payload = { posts, changelogs, features, profiles, purchases };
console.log(
	`Bilder: ${uploads} · Beiträge: ${posts.length} · Changelog: ${changelogs.length} · Features: ${features.length}` +
		` · Profile: ${profiles.length} · Käufe: ${purchases.length} · JSON ${JSON.stringify(payload).length} Byte`
);
if (DRY) process.exit(0);
const result = await call('/import', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify(payload)
});
console.log('Import fertig:', JSON.stringify(result));

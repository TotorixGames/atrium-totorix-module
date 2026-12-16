/**
 * Blog posts, changelog entries and gameplay features: mapping and saving. Used by the admin endpoints and the
 * Pocketbase import. Texts are cleaned on every save; images referenced in a text become the entry's images,
 * images the entry no longer uses are deleted (files after the transaction).
 */
import { sql } from 'drizzle-orm';
import { errors, isUniqueViolation, type Row, rowsOf, type Tx, toIso } from '$lib/sdk/server';
import { listToHtml } from './discord-markdown';
import { claimImages, db, imagesById, removeImageFiles, toImage, unusedImagePaths } from './files';
import { contentImageIds, sanitizeContent } from './html';
import type {
	Changelog,
	ChangelogInput,
	ChangelogType,
	ChangeSection,
	Feature,
	FeatureInput,
	ImageInfo,
	ImageOwnerType,
	Post,
	PostInput
} from './schemas';

const iso = (v: unknown): string => toIso(v as string | Date) ?? '';

export function toPost(r: Row, cover: ImageInfo | null): Post {
	return {
		id: String(r.id),
		slug: String(r.slug),
		title: String(r.title),
		excerpt: String(r.excerpt ?? ''),
		contentHtml: String(r.content_html ?? ''),
		cover,
		author: String(r.author ?? ''),
		published: Boolean(r.published),
		date: iso(r.date),
		updatedAt: iso(r.updated_at)
	};
}

export function toChangelog(r: Row): Changelog {
	return {
		id: String(r.id),
		version: String(r.version),
		title: String(r.title),
		contentHtml: String(r.content_html ?? ''),
		type: String(r.type) as ChangelogType,
		releasedAt: iso(r.released_at),
		published: Boolean(r.published),
		updatedAt: iso(r.updated_at),
		format: r.format === 'list' ? 'list' : 'text',
		sections: Array.isArray(r.sections) ? (r.sections as ChangeSection[]) : [],
		discordSentAt: r.discord_sent_at ? iso(r.discord_sent_at) : null
	};
}

export function toFeature(r: Row, image: ImageInfo | null): Feature {
	return {
		id: String(r.id),
		title: String(r.title),
		carouselText: String(r.carousel_text),
		detailHtml: String(r.detail_html ?? ''),
		image,
		sort: Number(r.sort ?? 0),
		published: Boolean(r.published),
		updatedAt: iso(r.updated_at)
	};
}

// --- Lists ----------------------------------------------------------------------------------------------------

export async function listPosts(tx: Tx, onlyPublished: boolean): Promise<Post[]> {
	const rows = await rowsOf(
		tx,
		onlyPublished
			? sql`SELECT * FROM posts WHERE published ORDER BY date DESC, id`
			: sql`SELECT * FROM posts ORDER BY date DESC, id`
	);
	const covers = await imagesById(
		tx,
		rows.map((r) => String(r.cover_image_id ?? ''))
	);
	return rows.map((r) => toPost(r, covers.get(String(r.cover_image_id ?? '')) ?? null));
}

export async function listChangelogs(tx: Tx, onlyPublished: boolean): Promise<Changelog[]> {
	const rows = await rowsOf(
		tx,
		onlyPublished
			? sql`SELECT * FROM changelogs WHERE published ORDER BY released_at DESC, id`
			: sql`SELECT * FROM changelogs ORDER BY released_at DESC, id`
	);
	return rows.map(toChangelog);
}

export async function listFeatures(tx: Tx, onlyPublished: boolean): Promise<Feature[]> {
	const rows = await rowsOf(
		tx,
		onlyPublished
			? sql`SELECT * FROM features WHERE published ORDER BY sort, title, id`
			: sql`SELECT * FROM features ORDER BY sort, title, id`
	);
	const images = await imagesById(
		tx,
		rows.map((r) => String(r.image_id ?? ''))
	);
	return rows.map((r) => toFeature(r, images.get(String(r.image_id ?? '')) ?? null));
}

export async function loadPost(tx: Tx, id: string): Promise<Post> {
	const [r] = await rowsOf(tx, sql`SELECT * FROM posts WHERE id = ${id}`);
	if (!r) throw errors.notFound('Beitrag nicht gefunden');
	const covers = await imagesById(tx, [String(r.cover_image_id ?? '')]);
	return toPost(r, covers.get(String(r.cover_image_id ?? '')) ?? null);
}

/** All images of an entry (editor: show uploaded images, even if not yet in the text) */
export async function imagesOf(tx: Tx, type: ImageOwnerType, id: string): Promise<ImageInfo[]> {
	const rows = await rowsOf(
		tx,
		sql`SELECT * FROM images WHERE owner_type = ${type} AND owner_id = ${id} ORDER BY created_at`
	);
	return rows.map(toImage);
}

// --- Save -----------------------------------------------------------------------------------------------------

/** Claims the images of a text and the extra image (cover), cleans the text, returns what to keep */
async function prepareContent(
	tx: Tx,
	type: ImageOwnerType,
	id: string,
	html: string,
	extraImage: string | null
): Promise<{ html: string; extra: string | null; keep: Set<string> }> {
	const allowed = await claimImages(tx, type, id, [
		...contentImageIds(html),
		...(extraImage ? [extraImage] : [])
	]);
	if (extraImage && !allowed.has(extraImage)) {
		throw errors.validation([{ path: ['image'], message: 'Bild gehört zu einem anderen Eintrag' }]);
	}
	const clean = sanitizeContent(html, (imageId) => allowed.has(imageId));
	const keep = new Set(contentImageIds(clean));
	if (extraImage) keep.add(extraImage);
	return { html: clean, extra: extraImage, keep };
}

/** Runs a save in a transaction and removes no longer used files afterwards */
async function saving<T>(run: (tx: Tx, drop: string[]) => Promise<T>): Promise<T> {
	const drop: string[] = [];
	try {
		const result = await db().transaction((tx) => run(tx, drop));
		await removeImageFiles(drop);
		return result;
	} catch (e) {
		if (isUniqueViolation(e)) {
			throw errors.conflict('Eintrag mit diesem Kurznamen (Slug) gibt es schon');
		}
		throw e;
	}
}

export interface SaveOptions {
	/** Update this id; `null` = new entry */
	id: string | null;
	/** Import: Pocketbase id of the entry (update instead of duplicate) */
	legacyId?: string | null;
	/** Import: keep the original timestamps */
	createdAt?: string | null;
}

/** Id of an entry: given, found by legacy id, or new */
async function resolveId(
	tx: Tx,
	table: 'posts' | 'changelogs' | 'features',
	opts: SaveOptions
): Promise<{ id: string; exists: boolean }> {
	if (opts.id) {
		const [r] = await rowsOf(
			tx,
			sql`SELECT id FROM ${sql.identifier(table)} WHERE id = ${opts.id}`
		);
		if (!r) throw errors.notFound('Eintrag nicht gefunden');
		return { id: opts.id, exists: true };
	}
	if (opts.legacyId) {
		const [r] = await rowsOf(
			tx,
			sql`SELECT id FROM ${sql.identifier(table)} WHERE legacy_id = ${opts.legacyId}`
		);
		if (r) return { id: String(r.id), exists: true };
	}
	return { id: crypto.randomUUID(), exists: false };
}

export function savePost(input: PostInput, opts: SaveOptions): Promise<Post> {
	return saving(async (tx, drop) => {
		const { id, exists } = await resolveId(tx, 'posts', opts);
		const c = await prepareContent(tx, 'post', id, input.contentHtml, input.coverImageId);
		if (exists) {
			await tx.execute(
				sql`UPDATE posts SET slug = ${input.slug}, title = ${input.title}, excerpt = ${input.excerpt},
						content_html = ${c.html}, cover_image_id = ${c.extra}, author = ${input.author},
						published = ${input.published}, date = ${input.date}, updated_at = now()
					WHERE id = ${id}`
			);
		} else {
			await tx.execute(
				sql`INSERT INTO posts (id, slug, title, excerpt, content_html, cover_image_id, author, published, date,
						legacy_id, created_at)
					VALUES (${id}, ${input.slug}, ${input.title}, ${input.excerpt}, ${c.html}, ${c.extra}, ${input.author},
						${input.published}, ${input.date}, ${opts.legacyId ?? null}, ${opts.createdAt ?? sql`now()`})`
			);
		}
		drop.push(...(await unusedImagePaths(tx, 'post', id, c.keep)));
		return loadPost(tx, id);
	});
}

export function saveChangelog(input: ChangelogInput, opts: SaveOptions): Promise<Changelog> {
	return saving(async (tx, drop) => {
		const { id, exists } = await resolveId(tx, 'changelogs', opts);
		// List format: the website HTML is generated from the sections (no images)
		const list = input.format === 'list';
		const sourceHtml = list ? listToHtml(input.sections) : input.contentHtml;
		const sections = JSON.stringify(list ? input.sections : []);
		const c = await prepareContent(tx, 'changelog', id, sourceHtml, null);
		if (exists) {
			await tx.execute(
				sql`UPDATE changelogs SET version = ${input.version}, title = ${input.title}, content_html = ${c.html},
						format = ${input.format}, sections = ${sections}::jsonb,
						type = ${input.type}, released_at = ${input.releasedAt}, published = ${input.published},
						updated_at = now()
					WHERE id = ${id}`
			);
		} else {
			await tx.execute(
				sql`INSERT INTO changelogs (id, version, title, content_html, format, sections, type, released_at,
						published, legacy_id, created_at)
					VALUES (${id}, ${input.version}, ${input.title}, ${c.html}, ${input.format}, ${sections}::jsonb,
						${input.type}, ${input.releasedAt}, ${input.published}, ${opts.legacyId ?? null},
						${opts.createdAt ?? sql`now()`})`
			);
		}
		drop.push(...(await unusedImagePaths(tx, 'changelog', id, c.keep)));
		const [r] = await rowsOf(tx, sql`SELECT * FROM changelogs WHERE id = ${id}`);
		return toChangelog(r!);
	});
}

export function saveFeature(input: FeatureInput, opts: SaveOptions): Promise<Feature> {
	return saving(async (tx, drop) => {
		const { id, exists } = await resolveId(tx, 'features', opts);
		const c = await prepareContent(tx, 'feature', id, input.detailHtml, input.imageId);
		if (exists) {
			await tx.execute(
				sql`UPDATE features SET title = ${input.title}, carousel_text = ${input.carouselText},
						detail_html = ${c.html}, image_id = ${c.extra}, sort = ${input.sort},
						published = ${input.published}, updated_at = now()
					WHERE id = ${id}`
			);
		} else {
			await tx.execute(
				sql`INSERT INTO features (id, title, carousel_text, detail_html, image_id, sort, published, legacy_id,
						created_at)
					VALUES (${id}, ${input.title}, ${input.carouselText}, ${c.html}, ${c.extra}, ${input.sort},
						${input.published}, ${opts.legacyId ?? null}, ${opts.createdAt ?? sql`now()`})`
			);
		}
		drop.push(...(await unusedImagePaths(tx, 'feature', id, c.keep)));
		const [r] = await rowsOf(tx, sql`SELECT * FROM features WHERE id = ${id}`);
		const images = await imagesById(tx, [String(r!.image_id ?? '')]);
		return toFeature(r!, images.get(String(r!.image_id ?? '')) ?? null);
	});
}

/** Deletes an entry with all its images */
export function deleteEntry(type: ImageOwnerType, id: string): Promise<void> {
	const table = { post: 'posts', changelog: 'changelogs', feature: 'features' }[type];
	return saving(async (tx, drop) => {
		drop.push(...(await unusedImagePaths(tx, type, id, new Set())));
		const rows = await rowsOf(
			tx,
			sql`DELETE FROM ${sql.identifier(table)} WHERE id = ${id} RETURNING id`
		);
		if (!rows.length) throw errors.notFound('Eintrag nicht gefunden');
	});
}

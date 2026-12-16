/**
 * Images of posts, changelog entries and gameplay features. Files live in the core storage (module `totorix-web`)
 * and are read and written with a system context AFTER the module checked access – editors and the store key need
 * no storage permissions. Call every `core.*` function OUTSIDE open module transactions.
 */
import { sql } from 'drizzle-orm';
import {
	core,
	errors,
	type ImageVariantSpec,
	moduleDb,
	type Row,
	rowsOf,
	secureFileResponse,
	type Tx
} from '$lib/sdk/server';
import {
	type ImageInfo,
	type ImageOwnerType,
	type ImageVariant,
	MAX_IMAGE_BYTES,
	MODULE_ID
} from './schemas';

export const db = () => moduleDb(MODULE_ID);
const filesCtx = () => core.auth.systemContext('totorix-web-files');

/** `card`: overview cards and carousel, `full`: detail view and images inside texts */
const VARIANT_SPECS: ImageVariantSpec[] = [
	{ name: 'card', maxEdge: 1000, format: 'webp', quality: 80 },
	{ name: 'full', maxEdge: 1920, format: 'webp', quality: 85 }
];

export const toImage = (r: Row): ImageInfo => ({
	id: String(r.id),
	alt: r.alt == null ? null : String(r.alt),
	width: Number(r.width),
	height: Number(r.height)
});

/** Remove files, best effort (errors are ignored) */
async function removeFiles(paths: readonly string[]): Promise<void> {
	if (!paths.length) return;
	await core.storage
		.removeMany(filesCtx(), { module: MODULE_ID, paths: [...paths] })
		.catch(() => undefined);
}

export interface StoreImageOptions {
	ownerType: ImageOwnerType | null;
	ownerId: string | null;
	alt?: string | null;
	/** Import: the same key returns the already stored image instead of a second copy */
	legacyKey?: string | null;
}

/**
 * Checks and stores an image (EXIF rotation, metadata removed, WebP variants). Returns the new image, or the
 * existing one when `legacyKey` was imported before.
 */
export async function storeImage(bytes: Uint8Array, opts: StoreImageOptions): Promise<ImageInfo> {
	if (opts.legacyKey) {
		const [existing] = await db().transaction((tx) =>
			rowsOf(tx, sql`SELECT * FROM images WHERE legacy_key = ${opts.legacyKey}`)
		);
		if (existing) return toImage(existing);
	}

	const processed = await core.images.process(bytes, {
		variants: VARIANT_SPECS,
		maxInputBytes: MAX_IMAGE_BYTES
	});
	const imageId = crypto.randomUUID();
	const paths: Partial<Record<ImageVariant, string>> = {};
	const uploaded: string[] = [];
	try {
		for (const spec of VARIANT_SPECS) {
			const variant = processed.variants.find((v) => v.name === spec.name);
			if (!variant) throw errors.unavailable('Bildverarbeitung unvollständig');
			const path = `images/${imageId}-${spec.name}.${variant.extension}`;
			await core.storage.upload(filesCtx(), {
				module: MODULE_ID,
				path,
				file: variant.bytes,
				contentType: variant.contentType,
				name: `${imageId}-${spec.name}.${variant.extension}`
			});
			uploaded.push(path);
			paths[spec.name as ImageVariant] = path;
		}
	} catch (e) {
		await removeFiles(uploaded);
		throw e;
	}

	const full = processed.variants.find((v) => v.name === 'full');
	try {
		const row = await db().transaction(async (tx) => {
			const [r] = await rowsOf(
				tx,
				sql`INSERT INTO images (id, owner_type, owner_id, alt, width, height, size_bytes, card_path, full_path,
						legacy_key)
					VALUES (${imageId}, ${opts.ownerType}, ${opts.ownerId}, ${opts.alt ?? null},
						${full?.width ?? processed.width}, ${full?.height ?? processed.height},
						${full?.bytes.byteLength ?? 0}, ${paths.card!}, ${paths.full!}, ${opts.legacyKey ?? null})
					RETURNING *`
			);
			return r!;
		});
		return toImage(row);
	} catch (e) {
		await removeFiles(uploaded);
		throw e;
	}
}

/** Images by id (for covers and feature images) */
export async function imagesById(tx: Tx, ids: readonly string[]): Promise<Map<string, ImageInfo>> {
	const map = new Map<string, ImageInfo>();
	const unique = [...new Set(ids.filter(Boolean))];
	if (!unique.length) return map;
	const rows = await rowsOf(
		tx,
		sql`SELECT * FROM images WHERE id IN (${sql.join(
			unique.map((i) => sql`${i}`),
			sql`, `
		)})`
	);
	for (const r of rows) map.set(String(r.id), toImage(r));
	return map;
}

/**
 * Attaches images to an entry: every referenced image without an owner (fresh upload or import) becomes the
 * entry's. Images of other entries stay where they are and are therefore not allowed in this text.
 * @returns ids the entry may use
 */
export async function claimImages(
	tx: Tx,
	ownerType: ImageOwnerType,
	ownerId: string,
	ids: readonly string[]
): Promise<Set<string>> {
	const unique = [...new Set(ids.filter(Boolean))];
	if (!unique.length) return new Set();
	const list = sql.join(
		unique.map((i) => sql`${i}`),
		sql`, `
	);
	await tx.execute(
		sql`UPDATE images SET owner_type = ${ownerType}, owner_id = ${ownerId}
			WHERE owner_id IS NULL AND id IN (${list})`
	);
	const rows = await rowsOf(
		tx,
		sql`SELECT id FROM images WHERE owner_type = ${ownerType} AND owner_id = ${ownerId} AND id IN (${list})`
	);
	return new Set(rows.map((r) => String(r.id)));
}

/**
 * Deletes the images of an entry that are no longer used (neither in the text nor as cover/image).
 * Runs after the transaction: returns the storage paths to remove.
 */
export async function unusedImagePaths(
	tx: Tx,
	ownerType: ImageOwnerType,
	ownerId: string,
	keep: ReadonlySet<string>
): Promise<string[]> {
	const rows = await rowsOf(
		tx,
		sql`SELECT id, card_path, full_path FROM images WHERE owner_type = ${ownerType} AND owner_id = ${ownerId}`
	);
	const drop = rows.filter((r) => !keep.has(String(r.id)));
	if (!drop.length) return [];
	await tx.execute(
		sql`DELETE FROM images WHERE id IN (${sql.join(
			drop.map((r) => sql`${String(r.id)}`),
			sql`, `
		)})`
	);
	return drop.flatMap((r) => [String(r.card_path), String(r.full_path)]);
}

/** Removes storage files after the transaction (best effort) */
export const removeImageFiles = removeFiles;

/** Image file as streamed response */
export async function imageResponse(path: string, cache: string): Promise<Response> {
	const { stream, file } = await core.storage.downloadStream(filesCtx(), {
		module: MODULE_ID,
		path
	});
	return secureFileResponse(stream, {
		contentType: file.contentType,
		size: file.size,
		name: path.split('/').pop() ?? 'bild',
		download: false,
		cache
	});
}

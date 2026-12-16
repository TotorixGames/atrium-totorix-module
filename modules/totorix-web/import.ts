/**
 * Import from Pocketbase (one-off, repeatable). Pocketbase is the source of truth until the store switches over:
 * a second run updates the entries with the Pocketbase values instead of creating copies (keys: Pocketbase id,
 * Minecraft UUID, Tebex transaction id). Do not run it after the switch, it would overwrite newer data.
 */
import { sql } from 'drizzle-orm';
import { errors, rowsOf } from '$lib/sdk/server';
import { saveChangelog, saveFeature, savePost } from './content';
import { db } from './files';
import type { ImportInput, ImportResult } from './schemas';

export async function runImport(input: ImportInput): Promise<ImportResult> {
	// Content first: every entry in its own save (cleaning, images), outside of a common transaction.
	for (const { legacyId, ...post } of input.posts) await savePost(post, { id: null, legacyId });
	for (const { legacyId, ...entry } of input.changelogs) {
		await saveChangelog(entry, { id: null, legacyId });
	}
	for (const { legacyId, ...feature } of input.features) {
		await saveFeature(feature, { id: null, legacyId });
	}

	// Profiles and purchases in one transaction: XP and purchases stay consistent.
	await db().transaction(async (tx) => {
		const profileIds = new Map<string, string>();
		for (const p of input.profiles) {
			const [r] = await rowsOf(
				tx,
				sql`INSERT INTO profiles (id, uuid, name, xp, legacy_id, created_at)
					VALUES (${crypto.randomUUID()}, ${p.uuid}, ${p.name}, ${p.xp}, ${p.legacyId}, ${p.createdAt})
					ON CONFLICT (uuid) DO UPDATE SET name = EXCLUDED.name, xp = EXCLUDED.xp,
						legacy_id = EXCLUDED.legacy_id, created_at = EXCLUDED.created_at, updated_at = now()
					RETURNING id`
			);
			profileIds.set(p.legacyId, String(r!.id));
		}
		for (const p of input.purchases) {
			const profileId = profileIds.get(p.profileLegacyId);
			if (!profileId) {
				throw errors.validation([
					{
						path: ['purchases', p.legacyId],
						message: `Profil ${p.profileLegacyId} fehlt im Import`
					}
				]);
			}
			await tx.execute(
				sql`INSERT INTO purchases (id, transaction_id, profile_id, status, amount, currency, xp, products,
						paid_at, legacy_id, created_at)
					VALUES (${crypto.randomUUID()}, ${p.transactionId}, ${profileId}, ${p.status}, ${p.amount},
						${p.currency}, ${p.xp}, ${JSON.stringify(p.products)}::jsonb, ${p.paidAt}, ${p.legacyId},
						${p.createdAt})
					ON CONFLICT (transaction_id) DO UPDATE SET profile_id = EXCLUDED.profile_id,
						status = EXCLUDED.status, amount = EXCLUDED.amount, currency = EXCLUDED.currency, xp = EXCLUDED.xp,
						products = EXCLUDED.products, paid_at = EXCLUDED.paid_at, legacy_id = EXCLUDED.legacy_id,
						created_at = EXCLUDED.created_at, updated_at = now()`
			);
		}
	});

	return {
		posts: input.posts.length,
		changelogs: input.changelogs.length,
		features: input.features.length,
		profiles: input.profiles.length,
		purchases: input.purchases.length
	};
}

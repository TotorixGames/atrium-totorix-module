import { plugin } from '../db';

/** „rewards:<grant>:n“-Gründe → Bundle-ID der Belohnung, damit klar ist, wofür (Crate, Daily …). */
export async function bundlesOf(reasons: (string | null)[]): Promise<Record<string, string>> {
	const ids = new Map<string, string>();
	for (const r of reasons) {
		const m = r?.match(/^rewards:([0-9a-f-]{36}):\d+$/);
		if (m) ids.set(r!, m[1]!);
	}
	if (!ids.size) return {};
	const rows =
		await plugin`select grant_id::text as id, bundle_id from rewards_grants where grant_id = any(${[...new Set(ids.values())]}::uuid[])`.catch(
			() => []
		);
	const byId = new Map(rows.map((r) => [r.id as string, r.bundle_id as string]));
	return Object.fromEntries(
		[...ids].flatMap(([reason, id]) => (byId.get(id) ? [[reason, byId.get(id)!]] : []))
	);
}

import { plugin } from '../db';

export type Group = { name: string; weight: number; expiry: number };

// luckperms_players.primary_group ist oft veraltet: Rang = aktive group.*-Node mit dem höchsten weight.
// shortcut: server/world-Kontexte werden ignoriert (aktuell alles global), bei Kontext-Rängen erweitern.
export async function groupsOf(ids: string[]): Promise<Map<string, Group[]>> {
	const rows = await plugin<(Group & { uuid: string })[]>`
		select p.uuid, substr(p.permission, 7) as name, coalesce(w.weight, 0) as weight, p.expiry
		from luckperms_user_permissions p
		left join (select name, substr(permission, 8)::int as weight from luckperms_group_permissions where permission ~ '^weight\\.\\d+$') w
			on w.name = substr(p.permission, 7)
		where p.uuid = any(${ids}) and p.permission like 'group.%' and p.value
			and (p.expiry = 0 or p.expiry > extract(epoch from now()))
		order by weight desc, name`;
	const map = new Map<string, Group[]>();
	for (const { uuid, ...g } of rows) map.set(uuid, [...(map.get(uuid) ?? []), g]);
	return map;
}

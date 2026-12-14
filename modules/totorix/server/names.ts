import { plugin, agora } from '../db';

/** UUID → Anzeigename (player_srv, sonst LuckPerms, sonst Pantheon). */
export async function namesOf(ids: string[]): Promise<Record<string, string>> {
	const uniq = [...new Set(ids.filter(Boolean))];
	if (!uniq.length) return {};
	const [a, b] = await Promise.all([
		plugin<{ id: string; name: string }[]>`
			select u.id, coalesce(o.name, lp.username) as name from unnest(${uniq}::uuid[]) as u(id)
			left join player_srv_offline_players o on o.player_id = u.id left join luckperms_players lp on lp.uuid = u.id::text`,
		agora<
			{ id: string; name: string }[]
		>`select player as id, data->>'name' as name from pantheon_player where namespace = 'pantheon' and player = any(${uniq}::uuid[])`
	]);
	const out: Record<string, string> = {};
	for (const r of [...b, ...a]) if (r.name) out[r.id] = r.name;
	return out;
}

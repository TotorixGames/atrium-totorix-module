// Öffentliche Daten für die Website (Recht/Scope `totorix.website.read`). Nur Kennzahlen und Felder, die ohnehin
// im Spiel sichtbar sind: keine IPs, kein Chat, keine Strafen, keine Online-Namen (Vanish ist in der DB nicht
// erkennbar, eine Namensliste würde unsichtbare Teammitglieder verraten). Eine IP darf als Frage hereinkommen
// (`websiteSession`), aber nie in einer Antwort stehen.
import { plugin } from '../db';
import { groupsOf } from './groups';
import { ipForms } from './ip';

// Zusatzdaten aus Tabellen, die nicht jede Instanz hat: ein Fehler liefert eine leere Liste.
const safe = <T>(p: Promise<T>): Promise<T | null> =>
	p.catch((e) => (console.warn('[totorix:website]', (e as Error).message), null));

/**
 * Rang-Gewicht der LuckPerms-Gruppe `team`: Team-Ränge liegen darüber (t-supporter 470 … owner 1000), Spielerränge
 * darunter (vip 100 … creator 400). Wer einen Rang ab diesem Gewicht hat, gilt als Team.
 */
const TEAM_WEIGHT = 450;

/** Ranglisten zeigen nur Spieler: ohne aktiven Bann (Typ 0) und ohne Team (LuckPerms-Rang ab `TEAM_WEIGHT`). */
const listed = () => plugin`not exists (
		select 1 from totorix_active_punishments a join totorix_punishments p on p.id = a.punishment_id
		where a.victim_uuid = o.player_id and p.type = 0 and (a.end_time is null or a.end_time > now()))
	and o.player_id::text not in (
		select u.uuid from luckperms_user_permissions u
		join luckperms_group_permissions w on w.name = substr(u.permission, 7) and w.permission ~ '^weight[.][0-9]+$'
		where u.permission like 'group.%' and u.value and (u.expiry = 0 or u.expiry > extract(epoch from now()))
			and substr(w.permission, 8)::int >= ${TEAM_WEIGHT})`;

export async function websiteStatus() {
	const [s] = await plugin<
		{
			online: number;
			players: number;
			newPlayers7d: number;
			activePlayers24h: number;
			playtimeHours: number;
		}[]
	>`select
		(select count(distinct player_id)::int from player_srv_player_sessions
			where session_end is null and session_start > now() - interval '24 hours') as online,
		(select count(*)::int from player_srv_offline_players) as players,
		(select count(*)::int from player_srv_offline_players
			where first_seen > (extract(epoch from now() - interval '7 days') * 1000)) as "newPlayers7d",
		(select count(distinct player_id)::int from player_srv_player_sessions
			where session_start > now() - interval '24 hours') as "activePlayers24h",
		(select (coalesce(sum(playtime_millis), 0) / 3600000)::int from player_srv_offline_players) as "playtimeHours"`;
	return { ...s!, updatedAt: new Date().toISOString() };
}

export const TOPLISTS = ['playtime', 'coins'] as const;
export type Toplist = (typeof TOPLISTS)[number];

export async function websiteToplist(by: Toplist, limit: number) {
	const rows =
		by === 'coins'
			? await plugin<{ uuid: string; name: string; value: number }[]>`
				select o.player_id as uuid, o.name, b.balance::float8 as value
				from economy_balances b join player_srv_offline_players o on o.player_id = b.uuid
				where b.balance > 0 and ${listed()}
				order by b.balance desc, o.player_id limit ${limit}`
			: await plugin<{ uuid: string; name: string; value: number }[]>`
				select o.player_id as uuid, o.name, o.playtime_millis as value
				from player_srv_offline_players o
				where o.playtime_millis > 0 and ${listed()}
				order by o.playtime_millis desc, o.player_id limit ${limit}`;
	return {
		by,
		unit: by === 'coins' ? 'coins' : 'hours',
		entries: rows.map((r, i) => ({
			rank: i + 1,
			uuid: r.uuid,
			name: r.name,
			value:
				by === 'coins'
					? Math.round(r.value * 100) / 100
					: Math.round((r.value / 3_600_000) * 10) / 10
		})),
		updatedAt: new Date().toISOString()
	};
}

export async function websitePrices() {
	const rows = await plugin<
		{
			identity: string;
			category: string | null;
			buy_price: number | null;
			sell_price: number | null;
			updated_at: Date | null;
		}[]
	>`select identity, category, buy_price, sell_price, updated_at from itemprices_price order by category, identity`;
	const latest = rows.reduce<number>((m, r) => Math.max(m, r.updated_at?.getTime() ?? 0), 0);
	return {
		items: rows.map((r) => ({
			item: r.identity,
			category: r.category,
			buy: r.buy_price,
			sell: r.sell_price
		})),
		updatedAt: latest ? new Date(latest).toISOString() : null
	};
}

export async function websiteEvents() {
	const rows = await safe(
		plugin<
			{
				module_key: string;
				title: string | null;
				start_at: Date | null;
				end_at: Date | null;
				finalized_at: Date | null;
			}[]
		>`select module_key, title, start_at, end_at, finalized_at from events_competition
			where enabled order by start_at desc nulls last limit 20`
	);
	const now = Date.now();
	return (rows ?? []).map((r) => ({
		key: r.module_key,
		title: r.title,
		startsAt: r.start_at?.toISOString() ?? null,
		endsAt: r.end_at?.toISOString() ?? null,
		running:
			!r.finalized_at &&
			(r.start_at?.getTime() ?? 0) <= now &&
			(!r.end_at || r.end_at.getTime() > now)
	}));
}

/**
 * Profil eines Spielers für den Shop: UUID, aktueller LuckPerms-Rang (höchstes Gewicht zuerst), Spielzeit, Coins.
 * `null`, wenn der Name nie auf dem Server war. Groß-/Kleinschreibung egal, bei Namensdoppeln zählt der zuletzt aktive.
 */
export async function websitePlayer(name: string) {
	const [o] = await plugin<
		{
			uuid: string;
			name: string;
			first_seen: string;
			playtime_millis: string;
			coins: number | null;
		}[]
	>`select o.player_id as uuid, o.name, o.first_seen, o.playtime_millis,
			(select balance::float8 from economy_balances where uuid = o.player_id) as coins
		from player_srv_offline_players o where lower(o.name) = lower(${name})
		order by o.last_seen desc limit 1`;
	if (!o) return null;
	const groups = (await groupsOf([o.uuid])).get(o.uuid) ?? [];
	return {
		uuid: o.uuid,
		name: o.name,
		rank: groups[0]?.name ?? null,
		groups: groups.map((g) => g.name),
		firstSeen: new Date(Number(o.first_seen)).toISOString(),
		playtimeHours: Math.round((Number(o.playtime_millis) / 3_600_000) * 10) / 10,
		coins: o.coins === null ? null : Math.round(o.coins * 100) / 100
	};
}

/** Mehr Accounts als hier von einer IP in 24 h: geteilter Anschluss (CGNAT, WLAN), dann keine Vorschläge. */
const SESSION_MAX_ACCOUNTS = 3;

/**
 * „Bist du das?“: Accounts, die in den letzten 24 h von dieser IP gespielt haben, zuletzt aktiver zuerst.
 * Leer, wenn es mehr als `SESSION_MAX_ACCOUNTS` sind: Dann teilen sich Fremde die Adresse und Namen blieben besser verborgen.
 */
export async function websiteSession(ip: string) {
	const rows = await plugin<{ uuid: string; name: string }[]>`
		select o.player_id as uuid, o.name
		from player_srv_player_sessions s join player_srv_offline_players o on o.player_id = s.player_id
		where s.ip_address = any(${ipForms(ip)}) and s.session_start > now() - interval '24 hours'
		group by o.player_id, o.name order by max(s.session_start) desc limit ${SESSION_MAX_ACCOUNTS + 1}`;
	return { players: rows.length > SESSION_MAX_ACCOUNTS ? [] : rows };
}

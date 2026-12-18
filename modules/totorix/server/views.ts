// Daten der Seiten (früher SvelteKit-`load`s des eigenständigen Dashboards), je Seite eine Funktion.
import { errors } from '$lib/sdk/server';
import { plugin, agora } from '../db';
import { parseQuery } from '../shared/search-parse';
import { dayKeys } from '../shared/days';
import { groupsOf } from './groups';
import { dailyMinutes, hourMatrix } from './activity';
import { chatLines } from './chat';
import { plain, readableItems } from './item';
import { loadRecord } from './records';
import { search } from './search';
import { ipOf } from './ip';
import { bundlesOf } from './bundles';
import { SOURCES, timeline, type Source } from './log';
import { v7time } from './chat';
import { PAGE, pageOf, slice } from './paging';

type Q = URLSearchParams;
const like = (q: string) => '%' + q.replace(/[\\%_]/g, '\\$&') + '%';

const fail = (e: Error): never => {
	throw e;
};

/** Kanonische Spieler-UUID aus dem Pfad (auch ohne Bindestriche), sonst 404. */
export const playerId = (raw: string) =>
	parseQuery(raw).uuids[0] ?? fail(errors.notFound('Keine gültige UUID'));

// Zusatzdaten aus Tabellen, die nicht jede Instanz hat: ein Fehler blendet nur diesen Block aus.
const safe = <T>(p: Promise<T>): Promise<T | null> =>
	p.catch((e) => (console.warn('[totorix]', (e as Error).message), null));

export async function overview() {
	const [online, [stats], punishments, [crateStats], orders] = await Promise.all([
		// Offene Sessions der letzten 24h; ältere offene Sessions sind Proxy-Leichen.
		plugin`select s.player_id, s.session_start, o.name from player_srv_player_sessions s
			left join player_srv_offline_players o using (player_id)
			where s.session_end is null and s.session_start > now() - interval '24 hours' order by s.session_start`,
		plugin`select
			(select count(*)::int from player_srv_offline_players) as players,
			(select count(*)::int from player_srv_offline_players where first_seen > (extract(epoch from now() - interval '7 days') * 1000)) as new7,
			(select count(distinct player_id)::int from player_srv_player_sessions where session_start > now() - interval '24 hours') as active24,
			(select count(*)::int from totorix_active_punishments where end_time is null or end_time > now()) as "activePunishments"`,
		plugin`select id, type, victim_uuid, victim_name, reason, operator_name, start_time from totorix_punishments order by start_time desc limit 6`,
		agora`select count(*)::int as total, count(*) filter (where (data->>'opened_at')::bigint > (extract(epoch from now() - interval '24 hours') * 1000))::int as today
			from pantheon_doc where store = 'crates:openings'`,
		agora`select id, updated_at from pantheon_doc where store = 'pantebex:orders' order by updated_at desc limit 6`
	]);
	return { online, stats, punishments, crateStats, orders };
}

const DAYS = 56;

export async function players(q: Q) {
	const SORTS = {
		last: plugin`o.last_seen desc nulls last`,
		new: plugin`o.first_seen desc nulls last`,
		playtime: plugin`o.playtime_millis desc nulls last`,
		coins: plugin`b.balance desc nulls last`
	};
	const sort = (q.get('sort') ?? 'last') as keyof typeof SORTS;
	const text = q.get('q')?.trim() || null;
	const p = pageOf(q);
	const filter = text ? plugin`where o.name ilike ${like(text)}` : plugin``;

	const [rows, [count]] = await Promise.all([
		plugin<
			{
				player_id: string;
				name: string;
				last_seen: number;
				first_seen: number;
				playtime_millis: number;
				coins: number | null;
			}[]
		>`
			select o.player_id, o.name, o.last_seen, o.first_seen, o.playtime_millis, b.balance as coins
			from player_srv_offline_players o left join economy_balances b on b.uuid = o.player_id
			${filter} order by ${SORTS[sort] ?? SORTS.last}, o.player_id limit ${PAGE + 1} offset ${p * PAGE}`,
		plugin`select count(*)::int as n from player_srv_offline_players o ${filter}`
	]);
	const page = slice(rows);
	const ids = page.rows.map((r) => r.player_id);
	const [groups, activity, online, punished] = await Promise.all([
		groupsOf(ids),
		dailyMinutes(ids, DAYS),
		ids.length
			? plugin`select distinct player_id from player_srv_player_sessions where player_id = any(${ids}::uuid[]) and session_end is null and session_start > now() - interval '24 hours'`
			: [],
		ids.length
			? plugin`select distinct victim_uuid from totorix_active_punishments where victim_uuid = any(${ids}::uuid[]) and (end_time is null or end_time > now())`
			: []
	]);
	const on = new Set(online.map((o) => o.player_id));
	const pun = new Set(punished.map((o) => o.victim_uuid));
	return {
		sort,
		q: text,
		p,
		total: count!.n as number,
		hasMore: page.hasMore,
		days: dayKeys(DAYS),
		players: page.rows.map((r) => ({
			...r,
			group: groups.get(r.player_id)?.[0]?.name ?? null,
			online: on.has(r.player_id),
			punished: pun.has(r.player_id),
			activity: activity[r.player_id] ?? {}
		}))
	};
}

/** Kopf jeder Spielerseite. */
export async function player(id: string) {
	const [[off], [lp], [last], [bal], [pantheonName], [active], groups] = await Promise.all([
		plugin`select name, last_seen, first_seen, playtime_millis, afk_duration_millis from player_srv_offline_players where player_id = ${id}`,
		plugin`select username, primary_group from luckperms_players where uuid = ${id}`,
		plugin`select s.session_id, s.session_start, s.session_end, s.protocol_version, h.hostname
			from player_srv_player_sessions s left join player_srv_hostnames h using (hostname_id)
			where s.player_id = ${id} order by s.session_start desc limit 1`,
		plugin`select
			(select balance from economy_balances where uuid = ${id}) as coins,
			(select balance from eco_gems_balances where uuid = ${id}) as gems,
			(select balance from eco_rep_balances where uuid = ${id}) as rep,
			(select balance from abilities_skillpoints_balances where uuid = ${id}) as sp`,
		agora`select data->>'name' as name from pantheon_player where player = ${id} and namespace = 'pantheon'`,
		plugin`select count(*)::int as n from totorix_active_punishments where victim_uuid = ${id} and (end_time is null or end_time > now())`,
		groupsOf([id]).then((m) => m.get(id) ?? [])
	]);
	return {
		id,
		name: (off?.name ?? lp?.username ?? pantheonName?.name ?? id) as string,
		group: (groups[0]?.name ?? lp?.primary_group ?? null) as string | null,
		groups,
		offline: off ?? null,
		last: last ?? null,
		// Offene Session ohne Ende = online (abgestürzte Proxys hinterlassen evtl. Leichen, daher Startzeit mit anzeigen).
		online: !!last && !last.session_end && +last.session_start > Date.now() - 86400000,
		balances: bal as Record<'coins' | 'gems' | 'rep' | 'sp', number | null>,
		activePunishments: active!.n as number
	};
}

export async function playerOverview(id: string) {
	const [sessions, punishments, names, lookupNames, [summary], servers, tebex, alts, daily, hours] =
		await Promise.all([
			plugin`select s.session_id, s.session_start, s.session_end, s.protocol_version, h.hostname
			from player_srv_player_sessions s left join player_srv_hostnames h using (hostname_id)
			where s.player_id = ${id} order by s.session_start desc limit 6`,
			plugin`select id, type, reason, operator_name, start_time, end_time, revoked_at, scope
			from totorix_punishments where victim_uuid = ${id} order by start_time desc`,
			plugin`select name, updated from totorix_ban_names where uuid = ${id} order by updated desc`,
			safe(plugin`select name from player_srv_names_lookup where unique_id = ${id} order by name`),
			// Sessions auf 24h gekappt wie in activity.ts (offene Leichen/1970-Starts verfälschen sonst den Schnitt).
			plugin`select count(*)::int as sessions,
				avg(least(extract(epoch from session_end - session_start), 86400)) filter (where session_end > session_start) * 1000 as avg_ms,
				count(distinct ip_address)::int as ips, count(distinct date(session_start))::int as days
			from player_srv_player_sessions where player_id = ${id}`,
			safe(plugin`select sp.server_name, sum(sp.duration_millis)::bigint as ms from player_srv_session_server_playtime sp
			join player_srv_player_sessions s using (session_id) where s.player_id = ${id} group by 1 order by 2 desc limit 3`),
			safe(tebexOrders(id)),
			safe(altAccounts(id, 5)),
			dailyMinutes([id], 364).then((m) => m[id] ?? {}),
			hourMatrix(id, 364)
		]);
	return {
		sessions,
		punishments,
		names: [
			...new Set([
				...names.map((n) => n.name as string),
				...(lookupNames ?? []).map((n) => n.name as string)
			])
		],
		summary: { ...summary, servers: servers ?? [], tebex, alts },
		activity: { days: dayKeys(364), daily, hours }
	};
}

/** Tebex-Bestellungen des Spielers (über Lieferversuche zugeordnet) mit Summe je Währung. */
async function tebexOrders(id: string) {
	const rows = await agora<
		{
			id: string;
			date: string | null;
			amount: number | null;
			currency: string | null;
			status: string | null;
			products: string | null;
		}[]
	>`
		select o.id, r.raw->>'date' as date, (r.raw #>> '{subject,price,amount}')::numeric as amount,
			r.raw #>> '{subject,price,currency}' as currency, r.raw #>> '{subject,status,id}' as status,
			(select string_agg((p->>'name') || coalesce(' ×' || nullif(p->>'quantity', '1'), ''), ', ')
			 from jsonb_array_elements(case when jsonb_typeof(r.raw #> '{subject,products}') = 'array' then r.raw #> '{subject,products}' else '[]' end) p) as products
		from pantheon_doc o, lateral (select case when o.data->>'raw' like '{%' then (o.data->>'raw')::jsonb end as raw) r
		where o.store = 'pantebex:orders' and o.id in (
			select data->>'transaction_id' from pantheon_doc where store = 'pantebex:delivery_attempts' and data->>'player' = ${id})
		order by o.updated_at desc`;
	const totals: Record<string, number> = {};
	for (const r of rows)
		if (r.amount != null) totals[r.currency ?? '?'] = (totals[r.currency ?? '?'] ?? 0) + r.amount;
	// Webhooks enthalten nicht immer einen Preis (dann nur Anzahl und Produkte).
	return { orders: rows, totals };
}

const rewardText = (v: unknown) => {
	if (typeof v !== 'string' || !v.startsWith('{')) return v;
	try {
		return plain(JSON.parse(v));
	} catch {
		return v;
	}
};

/** Andere Accounts, die sich über dieselbe IP verbunden haben (Zweitaccounts, Geschwister, öffentliches WLAN). */
async function altAccounts(id: string, limit: number) {
	return plugin<
		{ player_id: string; name: string | null; shared_ips: number; last: Date; punished: boolean }[]
	>`
		select s.player_id, o.name, count(distinct s.ip_address)::int as shared_ips, max(s.session_start) as last,
			exists (select 1 from totorix_active_punishments a where a.victim_uuid = s.player_id and (a.end_time is null or a.end_time > now())) as punished
		from player_srv_player_sessions s left join player_srv_offline_players o using (player_id)
		where s.ip_address in (select distinct ip_address from player_srv_player_sessions where player_id = ${id} and ip_address is not null)
			and s.player_id <> ${id}
		group by 1, 2 order by 3 desc, 4 desc limit ${limit}`;
}

export async function playerConnections(id: string) {
	const [ips, alts, hosts, versions, banned] = await Promise.all([
		plugin`select ip_address, count(*)::int as sessions, min(session_start) as first, max(session_start) as last,
				(select count(distinct player_id)::int from player_srv_player_sessions x where x.ip_address = s.ip_address) as accounts
			from player_srv_player_sessions s where player_id = ${id} and ip_address is not null group by 1 order by 4 desc limit 100`,
		safe(altAccounts(id, 100)),
		plugin`select coalesce(h.hostname, '–') as hostname, count(*)::int as sessions, max(s.session_start) as last
			from player_srv_player_sessions s left join player_srv_hostnames h using (hostname_id) where s.player_id = ${id} group by 1 order by 2 desc`,
		plugin`select protocol_version, count(*)::int as sessions, max(session_start) as last
			from player_srv_player_sessions where player_id = ${id} group by 1 order by 3 desc`,
		safe(
			plugin`select address, updated from totorix_ban_addresses where uuid = ${id} order by updated desc`
		)
	]);
	return {
		ips,
		alts,
		hosts,
		versions,
		banned: banned?.map((b) => ({ address: ipOf(b.address), updated: b.updated })) ?? null
	};
}

export async function playerProgress(id: string) {
	const [
		[info],
		skills,
		achievements,
		achievementProgress,
		gempass,
		gempassClaims,
		daily,
		dailyHistory,
		events,
		homes,
		shops,
		certificates,
		sales,
		[tax],
		bandit,
		extra,
		counters
	] = await Promise.all([
		plugin`select
				(select totorix_exp from progression_player where player_id = ${id}) as "Totorix-EXP",
				(select rewarded_level from progression_player where player_id = ${id}) as "Level (belohnt)",
				(select count(*)::int from achievements_rewards where player_id = ${id}) as "Achievements erhalten",
				(select count(*)::int from essentials_player_homes where owner = ${id}) as "Homes",
				(select selected from nametags_preferences where player = ${id}) as "Nametag",
				(select received_at from foundation_starter_kit where player_id = ${id}) as "Starter-Kit erhalten",
				(select received_at from cbsystems_tutorial where player_id = ${id}) as "Tutorial abgeschlossen",
				(select count(*)::int from rankvoucher where owner = ${id}) as "Voucher (Plugin-DB)"`,
		plugin`select skill_id, skill_exp, rewarded_level, updated_at from progression_skill where player_id = ${id} order by skill_exp desc`,
		safe(
			plugin`select reward_id, version, granted_time from achievements_rewards where player_id = ${id} order by granted_time desc limit 200`
		),
		safe(
			plugin`select target_id, progress, last_updated from achievements_player_progress where player_id = ${id} order by last_updated desc limit 200`
		),
		safe(
			plugin`select season_id, xp, premium_state, premium_at from gempass_progress where player_id = ${id} order by season_id desc`
		),
		safe(plugin`select season_id, track, count(*)::int as claims, max(level) as max_level, bool_or(paid) as paid
				from gempass_claims where player_id = ${id} group by 1, 2 order by 1 desc, 2`),
		safe(
			plugin`select current_streak, longest_streak, streak_savers, last_claim_timestamp, last_login from dailyreward_players where player_uid = ${id}`
		),
		safe(
			plugin`select date, daily_result, reward from dailyreward_login_history where player_uuid = ${id} order by date desc limit 30`
		),
		safe(
			plugin`select module_key, player_rank, score_millis from events_final_ranking where player_id = ${id} order by module_key`
		),
		safe(
			plugin`select name, location from essentials_player_homes where owner = ${id} order by name`
		),
		safe(
			plugin`select shop_id, world, x, y, z, created_at from streetshop_shop where owner_id = ${id}`
		),
		safe(
			plugin`select edition, bug, status, issued_at, issuer_name from foundation_bug_certificate where recipient_id = ${id} or holder_id = ${id} order by issued_at desc`
		),
		safe(plugin`select identity, sum(amount_sold)::bigint as sold, max(sell_day) as last from itemprices_daily_sell
				where player_id = ${id} and sell_day > current_date - 30 group by 1 order by 2 desc limit 15`),
		safe(
			plugin`select sum(tax_amount)::float8 as total, count(*)::int as n from economy_tax_transactions where player_uuid = ${id}`
		).then((r) => r ?? [null]),
		safe(plugin`select purchases from bandit_players where uuid = ${id}`),
		safe(plugin`select
				(select count(*)::int from achievements_objective_completions where player_id = ${id}) as "Ziele abgeschlossen",
				(select string_agg(emoji_id, ', ' order by emoji_id) from foundation_emoji_favorites where player_uuid = ${id}) as "Emoji-Favoriten",
				(select coin_slots || ' Coin / ' || gem_slots || ' Gem' from streetshop_profile where player_id = ${id}) as "Streetshop-Slots",
				(select credited_coins || ' gutgeschrieben, ' || owed_coins || ' offen, ' || sales || ' Verkäufe' from streetshop_earnings where owner_id = ${id}) as "Streetshop-Einnahmen"`),
		safe(
			plugin`select counter_id, value, updated_at from rewards_counters where player_id = ${id} order by counter_id`
		)
	]);
	return {
		info: {
			...info,
			'Steuern gezahlt': tax?.n ? `${tax.total} (${tax.n} Buchungen)` : null,
			'Bandit-Käufe': bandit?.[0]?.purchases ?? null,
			...extra?.[0]
		},
		counters,
		skills,
		achievements,
		achievementProgress,
		gempass,
		gempassClaims,
		daily: daily?.[0] ?? null,
		// Belohnung ist eine Text-Component (JSON) → Klartext, z. B. „379 Coins“
		dailyHistory: dailyHistory?.map((d) => ({ ...d, reward: rewardText(d.reward) })) ?? null,
		events,
		homes,
		shops,
		certificates,
		sales
	};
}

/** Moderation: Strafen (erhalten/vergeben), LuckPerms-Verlauf und -Rechte, Chat, Inventar-Snapshots. */
export async function playerModeration(id: string) {
	const [received, issued, lpActed, lpActor, permissions, chat, snapshots] = await Promise.all([
		plugin`select p.id, p.type, p.reason, p.operator, p.operator_name, p.scope, p.start_time, p.end_time, p.revoked_at,
				exists (select 1 from totorix_active_punishments a where a.punishment_id = p.id and (a.end_time is null or a.end_time > now())) as aktiv
			from totorix_punishments p where p.victim_uuid = ${id} order by p.start_time desc`,
		plugin`select id, type, victim_uuid, victim_name, reason, start_time, end_time, revoked_at
			from totorix_punishments where operator = ${id} order by start_time desc limit 200`,
		safe(
			plugin`select time, actor_uuid, actor_name, action from luckperms_actions where acted_uuid = ${id} order by id desc limit 200`
		),
		safe(
			plugin`select time, type, acted_uuid, acted_name, action from luckperms_actions where actor_uuid = ${id} order by id desc limit 200`
		),
		safe(plugin`select permission, value, server, world, expiry, contexts from luckperms_user_permissions
			where uuid = ${id} order by permission not like 'group.%', permission`),
		safe(agora`select id, server, with_data->>'text' as text from pantheon_audit
			where player = ${id} and action = 'pantheon:chat' order by id desc limit 200`),
		safe(plugin`select timestamp, save_cause, pinned, length(data)::int as bytes from husksync_user_data
			where player_uuid = ${id} order by timestamp desc limit 100`)
	]);
	return {
		received,
		issued,
		lpActed,
		lpActor,
		permissions,
		chat: chat?.map((c) => ({ ...c, at: v7time(c.id) })) ?? null,
		snapshots
	};
}

/** Server-weite Daten: Ränge, Warps, Events, LuckPerms-Log (Geld steht unter economy()). */
export async function server() {
	const [groups, warps, events, log] = await Promise.all([
		safe(plugin`select g.name,
				(select count(*)::int from luckperms_players p where p.primary_group = g.name) as primary,
				(select count(distinct uuid)::int from luckperms_user_permissions u where u.permission = 'group.' || g.name and u.value) as members,
				(select count(*)::int from luckperms_group_permissions gp where gp.name = g.name) as permissions
			from luckperms_groups g order by 3 desc, 1`),
		safe(plugin`select * from essentials_server_warps order by 1`),
		safe(
			plugin`select module_key, title, enabled, start_at, end_at, finalized_at from events_competition order by start_at desc`
		),
		safe(
			plugin`select id, time, actor_uuid, actor_name, type, acted_uuid, acted_name, action from luckperms_actions order by id desc limit 200`
		)
	]);
	return {
		groups,
		// location = "server;welt;x;y;z;yaw;pitch", Anzeigename mit MiniMessage-Tags
		warps:
			warps?.map((w) => {
				const [srv, world, x, y, z] = String(w.location).split(';');
				return {
					Name: w.name,
					Anzeige: w.display_name?.replace(/<[^>]*>/g, '') ?? null,
					Recht: w.permission,
					Server: srv,
					Welt: world,
					Position: [x, y, z].map((n) => Math.round(Number(n))).join(' / ')
				};
			}) ?? null,
		events,
		log
	};
}

export async function playerSessions(id: string, q: Q) {
	const p = pageOf(q);
	const [rows, [stats], servers] = await Promise.all([
		plugin`select s.session_id, s.session_start, s.session_end, s.ip_address, s.protocol_version, h.hostname, s.afk_duration_millis, s.end_reason,
			(select string_agg(server_name || ' ' || round(duration_millis / 60000.0) || 'm', ', ' order by duration_millis desc)
			 from player_srv_session_server_playtime sp where sp.session_id = s.session_id) as servers
			from player_srv_player_sessions s left join player_srv_hostnames h using (hostname_id)
			where s.player_id = ${id} order by s.session_start desc limit ${PAGE + 1} offset ${p * PAGE}`,
		plugin`select count(*)::int as n from player_srv_player_sessions where player_id = ${id}`,
		plugin`select sp.server_name, sum(sp.duration_millis)::bigint as ms from player_srv_session_server_playtime sp
			join player_srv_player_sessions s using (session_id) where s.player_id = ${id} group by 1 order by 2 desc`
	]);
	return { p, total: stats!.n as number, servers, ...slice(rows) };
}

type TxGroup = {
	reason: string | null;
	n: number;
	v_from: number;
	v_to: number;
	t_from: Date;
	t_to: Date;
	total: number;
	min: number;
	max: number;
	later: number;
};

const CURRENCIES = {
	coins: { label: 'Coins', logs: 'economy_logs', bal: 'economy_balances' },
	gems: { label: 'Gems', logs: 'eco_gems_logs', bal: 'eco_gems_balances' },
	rep: { label: 'Reputation', logs: 'eco_rep_logs', bal: 'eco_rep_balances' },
	sp: {
		label: 'Skillpunkte',
		logs: 'abilities_skillpoints_logs',
		bal: 'abilities_skillpoints_balances'
	}
} as const;

/**
 * Wirtschaft einer Währung (c): Geldmenge aller Währungen, Verlauf der Geldmenge (365 Tage), Verteilung nach
 * Größenklassen (Zehnerpotenzen), reichste Spieler, Quellen und Senken der letzten 30 Tage, Steuerkasse.
 */
export async function economy(url: Q) {
	const c = (url.get('c') ?? 'coins') as keyof typeof CURRENCIES;
	const cur = CURRENCIES[c] ?? CURRENCIES.coins;
	const logs = plugin(cur.logs),
		balT = plugin(cur.bal);
	const [[money], [stats], brackets, top, buckets, flows, tax] = await Promise.all([
		plugin`select
			(select sum(balance)::float8 from economy_balances) as coins,
			(select sum(balance)::float8 from eco_gems_balances) as gems,
			(select sum(balance)::float8 from eco_rep_balances) as rep,
			(select sum(balance)::float8 from abilities_skillpoints_balances) as sp`,
		// ntile(100): Perzentil-Gruppe je Konto, 1 = reichstes Prozent.
		plugin`with r as (select balance, ntile(100) over (order by balance desc) as pct from ${balT} where balance > 0)
			select count(*)::int as holders, percentile_cont(0.5) within group (order by balance)::float8 as median,
				(sum(balance) filter (where pct = 1) / nullif(sum(balance), 0))::float8 as top1,
				(sum(balance) filter (where pct <= 10) / nullif(sum(balance), 0))::float8 as top10
			from r`,
		// k = Zehnerpotenz des Kontostands (−1 = unter 1, 6 = ab 1 Mio.)
		plugin`select case when balance < 1 then -1 else least(floor(log(balance::float8))::int, 6) end as k,
				count(*)::int as n, sum(balance)::float8 as sum
			from ${balT} group by 1 order by 1`,
		plugin`select b.uuid, o.name, b.balance::float8 as balance from ${balT} b
			left join player_srv_offline_players o on o.player_id = b.uuid order by b.balance desc limit 10`,
		plugin`select date_trunc('day', created_at, 'Europe/Berlin') as t, sum(relative_change)::float8 as d, count(*)::int as n
			from ${logs} where created_at > now() - interval '365 days' group by 1 order by 1`,
		plugin`select reason, count(*)::int as n, sum(relative_change)::float8 as sum from ${logs}
			where created_at > now() - interval '30 days' group by 1 order by abs(sum(relative_change)) desc limit 24`,
		safe(plugin`select balance::float8 as balance, (select count(*)::int from economy_tax_transactions) as buchungen,
				(select sum(tax_amount)::float8 from economy_tax_transactions where created_at > now() - interval '7 days') as woche, updated_at
			from economy_tax_account`)
	]);
	// Rückwärts vom heutigen Stand wie beim Spieler: Stand am Tagesende = heute minus alle späteren Änderungen.
	const supply = (money?.[c] as number | null) ?? 0;
	let run = supply - buckets.reduce((a, b) => a + b.d, 0);
	const points = buckets.map((b) => ({ t: b.t as Date, v: (run += b.d), n: b.n as number }));
	const bundles = await bundlesOf(flows.map((r) => r.reason));
	return {
		c,
		label: cur.label,
		currencies: Object.entries(CURRENCIES).map(([k, v]) => ({ k, label: v.label })),
		money,
		supply,
		stats,
		brackets,
		top,
		points,
		flows: flows.map((r) => ({ ...r, bundle: bundles[r.reason ?? ''] ?? null })),
		tax: tax?.[0] ?? null
	};
}

export async function playerTransactions(id: string, url: Q) {
	const c = (url.get('c') ?? 'coins') as keyof typeof CURRENCIES;
	const cur = CURRENCIES[c] ?? CURRENCIES.coins;
	const p = pageOf(url);
	const q = url.get('q')?.trim() || null;
	const logs = plugin(cur.logs),
		balT = plugin(cur.bal);
	// Klick im Graphen: auf einen Bucket (Stunde/Tag, Berliner Zeit) einschränken.
	const u = url.get('u') === 'hour' ? 'hour' : 'day';
	const bParam = url.get('b');
	const b = bParam && !isNaN(Date.parse(bParam)) ? new Date(bParam) : null;
	const inBucket = b ? plugin`and date_trunc(${u}, created_at, 'Europe/Berlin') = ${b}` : plugin``;

	const [[bal], buckets, rows, top] = await Promise.all([
		plugin`select balance from ${balT} where uuid = ${id}`,
		plugin`with s as (select case when max(created_at) - min(created_at) < interval '3 days' then 'hour' else 'day' end as u from ${logs} where uuid = ${id})
			select date_trunc((select u from s), created_at, 'Europe/Berlin') as t, sum(relative_change)::float8 as d, count(*)::int as n, (select u from s) as u
			from ${logs} where uuid = ${id} group by 1 order by 1`,
		// Saldo nach jeder Buchung = aktueller Saldo minus alle späteren Änderungen (Logs beginnen nicht immer bei 0).
		// Aufeinanderfolgende Versionen mit gleichem Grund werden zu einer Zeile gebündelt (Gaps-and-Islands).
		plugin<TxGroup[]>`with x as (
				select version, created_at, relative_change, reason,
					coalesce(sum(relative_change) over (order by version desc rows between unbounded preceding and 1 preceding), 0) as later,
					row_number() over (order by version) - row_number() over (partition by reason order by version) as g
				from ${logs} where uuid = ${id}
			)
			select reason, count(*)::int as n, min(version) as v_from, max(version) as v_to, min(created_at) as t_from, max(created_at) as t_to,
				sum(relative_change)::float8 as total, min(relative_change)::float8 as min, max(relative_change)::float8 as max,
				(array_agg(later order by version desc))[1]::float8 as later
			from x where true ${inBucket} group by reason, g
			having ${q}::text is null or reason ilike ${like(q ?? '')}
			order by v_to desc limit ${PAGE + 1} offset ${p * PAGE}`,
		plugin`select reason, count(*)::int as n, sum(relative_change)::float8 as sum from ${logs} where uuid = ${id} ${inBucket}
			group by 1 order by abs(sum(relative_change)) desc limit 12`
	]);

	const current = (bal?.balance as number | undefined) ?? 0;
	const total = buckets.reduce((a, b) => a + b.d, 0);
	let run = current - total;
	const points = buckets.map((b) => ({ t: b.t as Date, v: (run += b.d), n: b.n as number }));
	const page = slice(rows);
	const bundles = await bundlesOf(page.rows.map((r) => r.reason));
	return {
		c,
		label: cur.label,
		currencies: Object.entries(CURRENCIES).map(([k, v]) => ({ k, label: v.label })),
		current,
		points,
		hourly: buckets[0]?.u === 'hour',
		top,
		q,
		b: b?.toISOString() ?? null,
		u,
		p,
		hasMore: page.hasMore,
		rows: page.rows.map((r) => ({
			...r,
			after: current - r.later,
			bundle: bundles[r.reason ?? ''] ?? null
		}))
	};
}

export async function playerRewards(id: string, q: Q) {
	const p = pageOf(q);
	const [grants, [counts], openings, vouchers, gifts, orders] = await Promise.all([
		plugin`select grant_id, bundle_id, revision, reason, status, payload, claimed_at, applied_at
			from rewards_grants where player_id = ${id} order by claimed_at desc nulls last limit ${PAGE + 1} offset ${p * PAGE}`,
		plugin`select count(*)::int as total, count(*) filter (where status <> 'APPLIED')::int as open from rewards_grants where player_id = ${id}`,
		agora`select id, data from pantheon_doc where store = 'crates:openings' and data->>'player' = ${id}
			order by (data->>'opened_at')::bigint desc limit 100`,
		agora`select id, data from pantheon_doc where store = 'rankvoucher:vouchers' and data->>'owner' = ${id}`,
		agora`select id, data from pantheon_doc where store = 'rankvoucher:gifts' and (data->>'receiver' = ${id} or data->>'gifter' = ${id})`,
		agora`select distinct data->>'transaction_id' as tx from pantheon_doc where store = 'pantebex:delivery_attempts' and data->>'player' = ${id}`
	]);
	return {
		p,
		counts,
		openings: readableItems(openings),
		vouchers,
		gifts,
		orders,
		...slice(readableItems(grants))
	};
}

export async function playerRecords(id: string) {
	return {
		records:
			await agora`select namespace, data, version, updated_at from pantheon_player where player = ${id} order by namespace`
	};
}

export async function playerAudit(id: string, q: Q) {
	const p = pageOf(q);
	const action = q.get('a') || null;
	const [rows, actions] = await Promise.all([
		// id ist UUIDv7 und damit zeitlich sortierbar; nutzt den Index (player, id desc).
		agora`select id, action, server, world, x, y, z, target, with_data from pantheon_audit
			where player = ${id} and (${action}::text is null or action = ${action}) order by id desc limit ${PAGE + 1} offset ${p * PAGE}`,
		agora`select action, count(*)::int as n from pantheon_audit where player = ${id} group by 1 order by 2 desc`
	]);
	return { p, action, actions, ...slice(rows) };
}

export async function chat(q: Q) {
	const events = q.has('events');
	const server = q.get('server') || null;
	const uuid = (k: string) => {
		const v = q.get(k);
		return v ? (parseQuery(v).uuids[0] ?? fail(errors.badRequest(`Ungültige ID in ${k}`))) : null;
	};
	const before = uuid('before'),
		after = uuid('after'),
		at = uuid('at');
	const o = { events, server };
	const N = 100;

	let lines;
	if (at) {
		const [older, newer] = await Promise.all([
			chatLines({ ...o, dir: 'before', id: at, limit: 40 }),
			chatLines({ ...o, dir: 'after', id: at, limit: 41 })
		]);
		lines = [...older, ...newer];
	} else if (after) lines = await chatLines({ ...o, dir: 'after', id: after, limit: N });
	else
		lines = await chatLines({
			...o,
			dir: before ? 'before' : 'latest',
			id: before ?? undefined,
			limit: N
		});

	const servers =
		await agora`select distinct server from pantheon_audit where action = 'pantheon:chat' order by 1`;
	return {
		lines,
		at,
		scrollEnd: !at && !after,
		events,
		server,
		servers: servers.map((s) => s.server as string)
	};
}

export async function crates() {
	const [byCrate, recent, keys] = await Promise.all([
		agora`select data->>'crate' as crate, data->>'rarity' as rarity, count(*)::int as n from pantheon_doc
			where store = 'crates:openings' group by 1, 2 order by 1, 3 desc`,
		agora`select id, data from pantheon_doc where store = 'crates:openings' order by (data->>'opened_at')::bigint desc nulls last limit 50`,
		agora`select k.key, sum((k.value #>> '{}')::numeric)::float8 as total, count(*) filter (where (k.value #>> '{}')::numeric > 0)::int as holders
			from pantheon_player p, jsonb_each(p.data) k where p.namespace = 'crates' and k.key like 'keys_%' and jsonb_typeof(k.value) = 'number' group by 1 order by 1`
	]);
	return { byCrate, recent: readableItems(recent), keys };
}

export async function items() {
	const [rows, enchants, sold] = await Promise.all([
		plugin`select identity, category, buy_price, sell_price, damage_policy, notes, updated_at from itemprices_price order by category, identity`,
		plugin`select enchantment, level, buy_value, sell_value from itemprices_enchantment_value order by 1, 2`,
		plugin`select identity, sum(amount_sold)::bigint as sold, count(distinct player_id)::int as players from itemprices_daily_sell
			where sell_day > current_date - 7 group by 1 order by 2 desc limit 15`
	]);
	return { items: rows, enchants, sold };
}

export async function punishments(q: Q) {
	const p = pageOf(q);
	const active = q.has('active');
	const rows =
		await plugin`select p.id, p.type, p.victim_uuid, p.victim_name, p.reason, p.operator_name, p.start_time, p.end_time, p.revoked_at,
			exists (select 1 from totorix_active_punishments a where a.punishment_id = p.id) as aktiv
		from totorix_punishments p
		where ${!active} or exists (select 1 from totorix_active_punishments a where a.punishment_id = p.id and (a.end_time is null or a.end_time > now()))
		order by p.start_time desc limit ${PAGE + 1} offset ${p * PAGE}`;
	return { p, active, ...slice(rows) };
}

/** Gesamt-Log um Zeitpunkt t (ISO oder Epoch-Millis, Standard jetzt), optional nur ein Spieler und bestimmte Quellen. */
export async function log(q: Q) {
	const raw = q.get('t');
	const t = raw ? new Date(/^\d+$/.test(raw) ? Number(raw) : raw) : new Date();
	if (isNaN(+t)) fail(errors.badRequest('Ungültiger Zeitpunkt t'));
	const player = q.get('player') ? playerId(q.get('player')!) : null;
	const all = Object.keys(SOURCES) as Source[];
	const picked = (q.get('src') ?? '').split(',').filter((s): s is Source => s in SOURCES);
	const srcs = new Set(picked.length ? picked : all);
	const res = await timeline(t, player, srcs);
	return {
		t,
		player,
		sources: SOURCES,
		active: [...srcs],
		...res
	};
}

/** Suchseite; `redirect`, wenn die Eingabe eindeutig ist (außer mit `all`). */
export async function searchPage(q: Q) {
	const text = (q.get('q') ?? '').slice(0, 2000);
	const res = await search(text);
	let redirect: string | null = null;
	if (!q.has('all')) {
		// Eingabe ist genau eine Spieler-UUID → Spieler gewinnt, auch wenn es z. B. ein gleichnamiges Crate-Profil gibt.
		const uuids = parseQuery(text).uuids;
		const pl =
			uuids.length === 1 && res.hits.find((h) => h.group === 'Spieler' && h.player === uuids[0]);
		const main = res.hits.filter((h) => h.group !== 'Vorkommen' && h.group !== 'Erwähnt in');
		redirect = pl ? pl.href : main.length === 1 ? main[0]!.href : null;
	}
	return { q: text, redirect, ...res };
}

export async function record(q: Q) {
	const kind = q.get('k') ?? '';
	const rec = readableItems(await loadRecord(kind, (q.get('id') ?? '').split('/')));
	const [p] = rec.player
		? await plugin`select coalesce(o.name, lp.username) as name from (select ${rec.player}::uuid as id) x
			left join player_srv_offline_players o on o.player_id = x.id left join luckperms_players lp on lp.uuid = x.id::text`.catch(
				() => []
			)
		: [];
	return { record: rec, playerName: (p?.name as string | undefined) ?? null };
}

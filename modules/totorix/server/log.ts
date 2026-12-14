// Gesamt-Log: alle Ereignisse aus beiden Datenbanken auf einer Zeitachse um einen Zeitpunkt.
import { plugin, agora } from '../db';
import { namesOf } from './names';
import { bundlesOf } from './bundles';
import { v7time } from './chat';
import { BASE, playerHref, recHref } from '../shared/format';
import { bundleText, endReasonText, grantStatusText, lpText, reasonText } from '../shared/explain';

export type LogEntry = {
	key: string;
	at: Date;
	src: string;
	player: string | null;
	name?: string | null;
	text: string;
	/** Rohwert für Entwickler, wenn text übersetzt ist */
	raw?: string | null;
	href: string | null;
};

type Dir = 'before' | 'after';
type Opts = { t: Date; dir: Dir; player: string | null; n: number; name?: string | null };

export const SOURCES = {
	chat: 'Chat',
	msg: 'Privat (/msg)',
	cmd: 'Befehle',
	session: 'Login/Logout',
	switch: 'Serverwechsel',
	punish: 'Strafen',
	money: 'Konto',
	perms: 'Ränge/Rechte',
	reward: 'Belohnungen',
	crate: 'Crates',
	other: 'Sonstiges'
} as const;
export type Source = keyof typeof SOURCES;

const MSG = ['msg', 'tell', 'w', 'whisper', 'm', 'r', 'reply', 'pm', 'dm'];

/** Kleinste UUIDv7 zur Zeit t (pantheon_audit.id ist zeitlich sortierbar). */
export function v7bound(t: Date) {
	const h = Math.max(0, t.getTime()).toString(16).padStart(12, '0');
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-0000-0000-000000000000`;
}

// Vergleich/Sortierung je Richtung; Fragmente müssen vom selben Pool stammen.
const pg = (sql: typeof plugin, dir: Dir) =>
	dir === 'before' ? { cmp: sql`<`, ord: sql`desc` } : { cmp: sql`>=`, ord: sql`asc` };

async function audit(o: Opts, srcs: Set<Source>): Promise<LogEntry[]> {
	const actions = [
		...(srcs.has('chat') ? ['pantheon:chat'] : []),
		...(srcs.has('msg') || srcs.has('cmd') ? ['pantheon:command'] : []),
		...(srcs.has('switch') ? ['pantheon:switch'] : [])
	];
	const other = srcs.has('other');
	if (!actions.length && !other) return [];
	const { cmp, ord } = pg(agora, o.dir);
	// Befehle filtern wir erst hier nach msg/sonstige, daher großzügiger laden.
	const rows = await agora`select id, action, player, server, with_data from pantheon_audit
		where id ${cmp} ${v7bound(o.t)}::uuid and (${o.player}::uuid is null or player = ${o.player}::uuid
			-- /msg an den gefilterten Spieler gehört zu seinem Gespräch (Ziel steht nur als Name in der Zeile)
			or (${srcs.has('msg') && !!o.name} and action = 'pantheon:command' and with_data->>'command' = any(${MSG})
				and lower(split_part(with_data->>'line', ' ', 2)) = lower(${o.name ?? ''})))
		and (action = any(${actions}) or (${other} and action not in ('pantheon:chat', 'pantheon:command', 'pantheon:switch', 'pantheon:join', 'pantheon:quit')))
		order by id ${ord} limit ${o.n * 3}`;
	const out: LogEntry[] = [];
	for (const r of rows) {
		const w = (r.with_data ?? {}) as Record<string, string>;
		const srv = String(r.server ?? '').replace('prod_', '');
		const base = { key: 'a' + r.id, at: v7time(r.id), player: r.player };
		if (r.action === 'pantheon:chat')
			out.push({
				...base,
				src: 'chat',
				text: `[${srv}] ${w.text ?? ''}`,
				href: `${BASE}/chat?at=${r.id}`
			});
		else if (r.action === 'pantheon:command') {
			const isMsg = MSG.includes(String(w.command ?? '').toLowerCase());
			if (isMsg ? !srcs.has('msg') : !srcs.has('cmd')) continue;
			const line = String(w.line ?? '');
			const text = isMsg
				? w.command === 'r' || w.command === 'reply'
					? `antwortet: ${line.replace(/^\S+\s*/, '')}`
					: `→ ${line.replace(/^\S+\s*/, '').replace(/^(\S+)\s*/, '$1: ')}`
				: `/${line}${w.cancelled ? ' (abgebrochen)' : ''}${w.unknown ? ' (unbekannt)' : ''}`;
			out.push({ ...base, src: isMsg ? 'msg' : 'cmd', text: `[${srv}] ${text}`, href: null });
		} else if (r.action === 'pantheon:switch')
			out.push({
				...base,
				src: 'switch',
				text: `wechselt ${w.from ?? '?'} → ${w.to ?? '?'}`,
				href: null
			});
		else
			out.push({
				...base,
				src: 'other',
				text: `${r.action}: ${w.description ?? JSON.stringify(w)}`,
				href: null
			});
	}
	return out;
}

async function sessions(o: Opts): Promise<LogEntry[]> {
	const { cmp, ord } = pg(plugin, o.dir);
	const rows = await plugin`select * from (
			select s.session_id, s.player_id, s.session_start as at, true as login, s.ip_address, h.hostname, s.protocol_version, null::text as end_reason, null::timestamp as start
			from player_srv_player_sessions s left join player_srv_hostnames h using (hostname_id)
			union all
			select session_id, player_id, session_end, false, ip_address, null, null, end_reason, session_start
			from player_srv_player_sessions where session_end is not null
		) x where at ${cmp} ${o.t} and (${o.player}::uuid is null or player_id = ${o.player}::uuid)
		order by at ${ord} limit ${o.n}`;
	return rows.map((r) => ({
		key: `s${r.session_id}${r.login ? 'i' : 'o'}`,
		at: r.at,
		src: 'session',
		player: r.player_id,
		text: r.login
			? `Login über ${r.hostname ?? '?'} · ${r.ip_address ?? ''} · Protokoll ${r.protocol_version ?? '?'}`
			: `Logout${r.end_reason ? ` (${endReasonText(r.end_reason)})` : ''}`,
		href: recHref('session', r.session_id)
	}));
}

async function punish(o: Opts): Promise<LogEntry[]> {
	const { cmp, ord } = pg(plugin, o.dir);
	const T = ['Ban', 'Mute', 'Warn', 'Kick'];
	const rows =
		await plugin`select id, type, victim_uuid, victim_name, operator, operator_name, reason, start_time, end_time
		from totorix_punishments where start_time ${cmp} ${o.t}
		and (${o.player}::uuid is null or victim_uuid = ${o.player}::uuid or operator = ${o.player}::uuid)
		order by start_time ${ord} limit ${o.n}`;
	return rows.map((r) => ({
		key: 'p' + r.id,
		at: r.start_time,
		src: 'punish',
		player: r.victim_uuid,
		text: `${T[r.type] ?? r.type} von ${r.operator_name ?? 'Konsole'}: ${r.reason}${r.end_time ? '' : r.type < 2 ? ' (permanent)' : ''}`,
		href: recHref('punishment', r.id)
	}));
}

async function money(o: Opts): Promise<LogEntry[]> {
	const { cmp, ord } = pg(plugin, o.dir);
	const q = (
		table: string,
		label: string
	) => plugin`select ${label} as cur, uuid, version, relative_change, reason, created_at
		from ${plugin(table)} where created_at ${cmp} ${o.t} and (${o.player}::uuid is null or uuid = ${o.player}::uuid)
		order by created_at ${ord} limit ${o.n}`;
	const parts = await Promise.all([
		q('economy_logs', 'Coins'),
		q('eco_gems_logs', 'Gems'),
		q('eco_rep_logs', 'Reputation'),
		q('abilities_skillpoints_logs', 'Skillpunkte')
	]);
	const bundles = await bundlesOf(parts.flat().map((r) => r.reason));
	return parts.flat().map((r) => ({
		key: `m${r.cur}${r.uuid}${r.version}`,
		at: r.created_at,
		src: 'money',
		player: r.uuid,
		text: `${r.relative_change > 0 ? '+' : ''}${r.relative_change.toLocaleString('de-DE')} ${r.cur} · ${reasonText(r.reason, bundles[r.reason])}`,
		raw: r.reason,
		href: playerHref(r.uuid, 'transactions')
	}));
}

async function perms(o: Opts): Promise<LogEntry[]> {
	const { cmp, ord } = pg(plugin, o.dir);
	const t = Math.floor(o.t.getTime() / 1000);
	const rows =
		await plugin`select id, time, actor_name, type, acted_uuid, acted_name, action from luckperms_actions
		where time ${cmp} ${t} and (${o.player}::text is null or acted_uuid = ${o.player}::text or actor_uuid = ${o.player}::text)
		order by time ${ord}, id ${ord} limit ${o.n}`;
	return rows.map((r) => ({
		key: 'l' + r.id,
		at: new Date(Number(r.time) * 1000),
		src: 'perms',
		player: r.type === 'U' && /^[0-9a-f-]{36}$/.test(r.acted_uuid) ? r.acted_uuid : null,
		text: `${r.actor_name} → ${r.acted_name}${r.type === 'G' ? ' (Gruppe)' : ''}: ${lpText(r.action)}`,
		raw: r.action,
		href: null
	}));
}

async function rewards(o: Opts): Promise<LogEntry[]> {
	const { cmp, ord } = pg(plugin, o.dir);
	const rows =
		await plugin`select grant_id, player_id, bundle_id, reason, status, coalesce(applied_at, claimed_at) as at from rewards_grants
		where coalesce(applied_at, claimed_at) ${cmp} ${o.t} and (${o.player}::uuid is null or player_id = ${o.player}::uuid)
		order by 6 ${ord} limit ${o.n}`;
	return rows.map((r) => ({
		key: 'r' + r.grant_id,
		at: r.at,
		src: 'reward',
		player: r.player_id,
		text: `${r.bundle_id ? bundleText(r.bundle_id) : (r.reason ?? 'Belohnung')} (${grantStatusText(r.status)})`,
		raw: r.bundle_id,
		href: recHref('grant', r.grant_id)
	}));
}

async function crates(o: Opts): Promise<LogEntry[]> {
	const { cmp, ord } = pg(agora, o.dir);
	const rows =
		await agora`select id, data->>'player' as player, data->>'crate' as crate, data->>'rarity' as rarity,
			(data->>'opened_at')::bigint as ms from pantheon_doc
		where store = 'crates:openings' and (data->>'opened_at')::bigint ${cmp} ${o.t.getTime()}
		and (${o.player}::text is null or data->>'player' = ${o.player}::text)
		order by 5 ${ord} limit ${o.n}`;
	return rows.map((r) => ({
		key: 'c' + r.id,
		at: new Date(Number(r.ms)),
		src: 'crate',
		player: r.player,
		text: `öffnet ${r.crate} (${r.rarity})`,
		href: recHref('doc', 'crates:openings', r.id)
	}));
}

// Fehlende Tabellen einer Instanz blenden nur ihre Quelle aus.
const safe = (p: Promise<LogEntry[]>) =>
	p.catch((e) => (console.warn('[totorix] log', (e as Error).message), [] as LogEntry[]));

async function side(o: Opts, srcs: Set<Source>) {
	const has = (s: Source) => srcs.has(s);
	const parts = await Promise.all([
		safe(audit(o, srcs)),
		has('session') ? safe(sessions(o)) : [],
		has('punish') ? safe(punish(o)) : [],
		has('money') ? safe(money(o)) : [],
		has('perms') ? safe(perms(o)) : [],
		has('reward') ? safe(rewards(o)) : [],
		has('crate') ? safe(crates(o)) : []
	]);
	const all = parts.flat().sort((a, b) => +a.at - +b.at);
	// Nächstliegende n Einträge dieser Seite
	return o.dir === 'before' ? all.slice(-o.n) : all.slice(0, o.n);
}

/** Einträge vor und ab t (je n), aufsteigend sortiert, mit Spielernamen. */
export async function timeline(t: Date, player: string | null, srcs: Set<Source>, n = 60) {
	const name = player ? ((await namesOf([player]))[player] ?? null) : null;
	const [before, after] = await Promise.all([
		side({ t, dir: 'before', player, n, name }, srcs),
		side({ t, dir: 'after', player, n, name }, srcs)
	]);
	const entries = [...before, ...after];
	const names = await namesOf(entries.map((e) => e.player!).filter(Boolean));
	for (const e of entries) e.name = e.player ? (names[e.player] ?? null) : null;
	return { entries, anchor: before.length, playerName: name };
}

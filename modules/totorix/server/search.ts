import { plugin, agora } from '../db';
import { parseQuery, type Hit } from '../shared/search-parse';
import { groupsOf } from './groups';
import { playerHref, recHref } from '../shared/format';
export type { Hit };

const STORE_LABEL: Record<string, string> = {
	'crates:openings': 'Crate-Opening',
	'crates:profiles': 'Crate-Profil',
	'rankvoucher:vouchers': 'Rang-Voucher',
	'rankvoucher:gifts': 'Voucher-Geschenk',
	'pantebex:orders': 'Tebex-Bestellung',
	'pantebex:delivery_attempts': 'Tebex-Lieferung'
};
export const storeLabel = (s: string) => STORE_LABEL[s] ?? s;

type Col = { db: 'plugin' | 'agora'; table: string; column: string };
let uuidCols: Promise<Col[]> | undefined;
let uuidColsFor: unknown; // Cache gilt nur für den aktuellen Pool (Connection-String kann sich ändern)

// Alle uuid-Spalten beider DBs, einmal pro Prozess: deckt auch neue Tabellen ohne Codeänderung ab.
export function uuidColumns() {
	const q = (sql: typeof plugin, db: Col['db']) =>
		sql<{ table: string; column: string }[]>`
		select c.table_name as table, c.column_name as column
		from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
		where c.table_schema = 'public' and c.data_type = 'uuid' and t.table_type = 'BASE TABLE'
		  and c.table_name !~ '_(bak|freeze)_|^pantheon_audit_\\d' order by 1, 2`.then((r) =>
			r.map((x) => ({ db, ...x }))
		);
	if (uuidColsFor !== plugin) {
		uuidCols = undefined;
		uuidColsFor = plugin;
	}
	uuidCols ??= Promise.all([q(plugin, 'plugin'), q(agora, 'agora')])
		.then((a) => a.flat())
		.catch((e) => ((uuidCols = undefined), Promise.reject(e)));
	return uuidCols;
}

async function players(ids: string[]): Promise<Hit[]> {
	const rows = await plugin<
		{ id: string; name: string | null; grp: string | null; last_seen: number | null }[]
	>`
		select u.id, coalesce(o.name, lp.username, hs.username) as name, lp.primary_group as grp, o.last_seen
		from unnest(${ids}::uuid[]) as u(id)
		left join player_srv_offline_players o on o.player_id = u.id
		left join luckperms_players lp on lp.uuid = u.id::text
		left join husksync_users hs on hs.uuid = u.id
		where o.player_id is not null or lp.uuid is not null or hs.uuid is not null`;
	const groups = rows.length ? await groupsOf(rows.map((r) => r.id)) : new Map();
	return rows.map((r) => ({
		group: 'Spieler',
		title: r.name ?? r.id,
		subtitle: [groups.get(r.id)?.[0]?.name ?? r.grp, r.id].filter(Boolean).join(' · '),
		href: playerHref(r.id),
		player: r.id
	}));
}

async function byUuid(u: string): Promise<Hit[]> {
	const [grants, docs, vouchers, husk, shop, audit, idem] = await Promise.all([
		plugin`select grant_id, player_id, bundle_id, status from rewards_grants where grant_id = ${u}`,
		agora`select store, id, data->>'player' as player from pantheon_doc where id = ${u}`,
		plugin`select id, owner, display_name from rankvoucher where id = ${u}`,
		plugin`select version_uuid, player_uuid, save_cause, timestamp from husksync_user_data where version_uuid = ${u}`,
		plugin`select shop_id, owner_id, world from streetshop_shop where shop_id = ${u}`,
		agora`select id, action, player from pantheon_audit where id = ${u} or trace = ${u} limit 5`,
		agora`select idempotency_key from pantheon_idempotency where idempotency_key = ${u}`
	]);
	return [
		...grants.map((g) => ({
			group: 'Belohnung',
			title: g.bundle_id ?? g.grant_id,
			subtitle: `Grant · ${g.status}`,
			href: recHref('grant', g.grant_id),
			player: g.player_id
		})),
		...docs.map((d) => ({
			group: storeLabel(d.store),
			title: d.id,
			subtitle: d.store,
			href: recHref('doc', d.store, d.id),
			player: d.player ?? undefined
		})),
		...vouchers.map((v) => ({
			group: 'Rang-Voucher',
			title: v.id,
			subtitle: 'rankvoucher (Plugin-DB)',
			href: recHref('voucher', v.id),
			player: v.owner
		})),
		...husk.map((h) => ({
			group: 'HuskSync-Snapshot',
			title: h.save_cause,
			subtitle: h.version_uuid,
			href: recHref('husksync', h.version_uuid),
			player: h.player_uuid
		})),
		...shop.map((s) => ({
			group: 'Streetshop',
			title: `Shop in ${s.world}`,
			subtitle: s.shop_id,
			href: recHref('streetshop', s.shop_id),
			player: s.owner_id
		})),
		...audit.map((a) => ({
			group: 'Audit',
			title: a.action,
			subtitle: a.id,
			href: recHref('audit', a.id),
			player: a.player ?? undefined
		})),
		...idem.map((i) => ({
			group: 'Idempotency-Key',
			title: i.idempotency_key,
			subtitle: 'pantheon_idempotency',
			href: recHref('idempotency', i.idempotency_key)
		}))
	];
}

// Fallback: in welchen Tabellen/Spalten kommt die UUID überhaupt vor?
async function occurrences(u: string): Promise<Hit[]> {
	const cols = await uuidColumns();
	const run = (sql: typeof plugin, cs: Col[]) =>
		cs.length
			? sql
					.unsafe(
						cs
							.map(
								(c, i) =>
									`select ${i} as i, count(*)::int as n from (select 1 from "${c.table}" where "${c.column}" = $1 limit 1000) x`
							)
							.join(' union all '),
						[u]
					)
					.then((r) => r.filter((x) => x.n > 0).map((x) => ({ ...cs[x.i]!, n: x.n as number })))
			: [];
	const found = (
		await Promise.all([
			run(
				plugin,
				cols.filter((c) => c.db === 'plugin')
			),
			run(
				agora,
				cols.filter((c) => c.db === 'agora')
			)
		])
	).flat();
	const jsonDocs =
		await agora`select store, id from pantheon_doc where data::text like ${'%' + u + '%'} limit 20`;
	return [
		...found.map((f) => ({
			group: 'Vorkommen',
			title: `${f.table}.${f.column}`,
			subtitle: `${f.n >= 1000 ? '1000+' : f.n} Zeile${f.n === 1 ? '' : 'n'} · ${f.db === 'plugin' ? 'Plugin-DB' : 'Agora'}`,
			href: recHref('rows', f.db, f.table, f.column, u)
		})),
		...jsonDocs.map((d) => ({
			group: 'Erwähnt in',
			title: d.id,
			subtitle: storeLabel(d.store),
			href: recHref('doc', d.store, d.id)
		}))
	];
}

async function byNumber(n: number): Promise<Hit[]> {
	const [sessions, punish] = await Promise.all([
		plugin`select session_id, player_id, session_start from player_srv_player_sessions where session_id = ${n}`,
		plugin`select id, victim_uuid, victim_name, reason from totorix_punishments where id = ${n}`
	]);
	return [
		...sessions.map((s) => ({
			group: 'Session',
			title: `Session #${s.session_id}`,
			subtitle: new Date(s.session_start).toLocaleString('de-DE'),
			href: recHref('session', s.session_id),
			player: s.player_id
		})),
		...punish.map((p) => ({
			group: 'Strafe',
			title: `#${p.id} ${p.victim_name ?? ''}`,
			subtitle: p.reason ?? '',
			href: recHref('punishment', p.id),
			player: p.victim_uuid ?? undefined
		}))
	];
}

async function byText(t: string): Promise<Hit[]> {
	const lower = t.toLowerCase();
	const like = lower.replace(/[\\%_]/g, '\\$&') + '%';
	const [names, docs, bundles, items] = await Promise.all([
		plugin`select l.unique_id from player_srv_names_lookup l where l.name like ${like} order by (l.name = ${lower}) desc, length(l.name) limit 8`,
		agora`select store, id, data->>'player' as player from pantheon_doc where id = ${t} or id = ${lower}`,
		t.length >= 3
			? plugin`select bundle_id, count(*)::int as n from rewards_revisions where bundle_id like ${'%' + like} group by 1 order by 1 limit 8`
			: [],
		t.length >= 3
			? plugin`select identity from itemprices_price where identity like ${like} or identity like ${'%:' + like} order by 1 limit 4`
			: []
	]);
	return [
		...(names.length ? await players(names.map((n) => n.unique_id)) : []),
		...docs.map((d) => ({
			group: storeLabel(d.store),
			title: d.id,
			subtitle: d.store,
			href: recHref('doc', d.store, d.id),
			player: d.player ?? undefined
		})),
		...bundles.map((b) => ({
			group: 'Belohnungs-Bundle',
			title: b.bundle_id,
			subtitle: `${b.n} Revision${b.n === 1 ? '' : 'en'}`,
			href: recHref('bundle', b.bundle_id)
		})),
		...items.map((i) => ({
			group: 'Item-Preis',
			title: i.identity,
			href: `/modules/totorix/items?q=${encodeURIComponent(i.identity)}`
		}))
	];
}

export async function search(input: string): Promise<{ hits: Hit[]; errors: string[] }> {
	const p = parseQuery(input);
	if (!p.text) return { hits: [], errors: [] };
	const jobs: Promise<Hit[]>[] = [];
	if (p.uuids.length)
		jobs.push(players(p.uuids), ...p.uuids.map(byUuid), ...p.uuids.slice(0, 3).map(occurrences));
	if (p.number !== null) jobs.push(byNumber(p.number));
	if (p.tebex) jobs.push(byText(p.tebex));
	if (!p.uuids.length && !p.tebex) jobs.push(byText(p.text));
	const settled = await Promise.allSettled(jobs);
	const hits: Hit[] = [];
	const seen = new Set<string>();
	for (const s of settled)
		if (s.status === 'fulfilled')
			for (const h of s.value)
				if (!seen.has(h.href)) {
					seen.add(h.href);
					hits.push(h);
				}
	const errors = settled.flatMap((s) =>
		s.status === 'rejected' ? [String(s.reason?.message ?? s.reason)] : []
	);
	return { hits, errors };
}

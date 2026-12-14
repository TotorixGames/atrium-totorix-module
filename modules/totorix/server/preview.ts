// Kompakte Vorschau für Hover-Karten: { kind, title, player?, fields: [label, text][], lines? }.
import { errors } from '$lib/sdk/server';
import { plugin } from '../db';
import { search } from './search';
import { loadRecord } from './records';
import { chatLines } from './chat';
import { namesOf } from './names';
import { groupsOf } from './groups';
import { parseQuery } from '../shared/search-parse';
import { BASE, dt, num, duration, ago, isEpochMs } from '../shared/format';

const PTYPE = ['Ban', 'Mute', 'Warn', 'Kick'];

function show(k: string, v: unknown): string | null {
	if (v === null || v === undefined || v === '') return null;
	if (v instanceof Date) return dt(v);
	if (isEpochMs(k, v)) return dt(v as number);
	if (Array.isArray(v) && v.every((c) => c && typeof c === 'object' && 'type' in c && 'data' in c))
		return v
			.map((c) =>
				c.type === 'currency'
					? String(c.data).split('|').reverse().join(' ')
					: `${c.type}: ${c.data}`
			)
			.join(' · ');
	if (typeof v === 'object') return JSON.stringify(v).slice(0, 160);
	return String(v).slice(0, 160);
}

// Kleinste UUID größer als id, damit "before" die Nachricht selbst einschließt.
function bump(id: string) {
	const n = (BigInt('0x' + id.replaceAll('-', '')) + 1n).toString(16).padStart(32, '0');
	return `${n.slice(0, 8)}-${n.slice(8, 12)}-${n.slice(12, 16)}-${n.slice(16, 20)}-${n.slice(20)}`;
}

export async function preview(q: URLSearchParams) {
	const chat = q.get('chat');
	if (chat) {
		const id = parseQuery(chat).uuids[0];
		if (!id) throw errors.badRequest('Ungültige ID');
		const lines = await chatLines({ dir: 'before', id: bump(id), limit: 9 }); // 8 davor + die Nachricht selbst
		return {
			kind: 'Chat-Kontext',
			title: 'Was davor geschrieben wurde',
			fields: [],
			lines,
			focus: id
		};
	}

	const text = (q.get('q') ?? '').slice(0, 2000);
	const { hits } = await search(text);
	const uuid = parseQuery(text).uuids[0];
	const player = hits.find((h) => h.group === 'Spieler' && h.player === uuid);
	if (player && uuid) {
		const [[o], groups, active, [hist]] = await Promise.all([
			plugin`select o.last_seen, o.first_seen, o.playtime_millis, b.balance from player_srv_offline_players o
				left join economy_balances b on b.uuid = o.player_id where o.player_id = ${uuid}`,
			groupsOf([uuid]),
			plugin`select p.type, p.reason, a.end_time from totorix_active_punishments a join totorix_punishments p on p.id = a.punishment_id
				where a.victim_uuid = ${uuid} and (a.end_time is null or a.end_time > now())`,
			plugin`select count(*)::int as n, max(start_time) as last from totorix_punishments where victim_uuid = ${uuid}`
		]);
		return {
			kind: 'Spieler',
			title: player.title,
			player: { id: uuid, name: player.title },
			fields: [
				[
					'Rang',
					groups
						.get(uuid)
						?.map((g) => g.name)
						.join(', ') ?? null
				],
				['Zuletzt gesehen', o ? ago(o.last_seen) : null],
				['Spielzeit', o ? duration(o.playtime_millis) : null],
				['Coins', o?.balance != null ? num(o.balance) : null],
				['Erster Join', o ? dt(o.first_seen) : null],
				[
					'⚠ Aktiv',
					active
						.map(
							(a) =>
								`${PTYPE[a.type] ?? a.type}: ${a.reason ?? '–'} (bis ${a.end_time ? dt(a.end_time) : 'permanent'})`
						)
						.join(' · ') || null
				],
				['Strafen gesamt', hist?.n ? `${hist.n}, zuletzt ${dt(hist.last)}` : 'keine']
			].filter(([, v]) => v)
		};
	}

	const hit = hits.find(
		(h) => h.group !== 'Vorkommen' && h.group !== 'Erwähnt in' && h.href.startsWith(`${BASE}/r?`)
	);
	if (!hit) {
		const occ = hits.filter((h) => h.group === 'Vorkommen');
		return {
			kind: 'Unbekannt',
			title: text,
			fields: occ.slice(0, 6).map((h) => [h.title, h.subtitle ?? ''])
		};
	}
	const u = new URL(hit.href, 'http://x');
	const r = await loadRecord(
		u.searchParams.get('k') ?? '',
		(u.searchParams.get('id') ?? '').split('/')
	);
	const names = r.player ? await namesOf([r.player]) : {};
	const fields = Object.entries(r.fields)
		.map(([k, v]) => [k, show(k, v)] as const)
		.filter(
			([k, v]) => v !== null && !/^(id|grant_id|store|version|player_id|player|owner|uuid)$/.test(k)
		)
		.slice(0, 9);
	const sections = r.sections
		.filter((s) => s.rows.length)
		.map((s) => [s.title, `${s.rows.length} Einträge`] as const);
	return {
		kind: r.kind,
		title: r.title,
		href: hit.href,
		player: r.player ? { id: r.player, name: names[r.player] ?? r.player } : null,
		fields: [...fields, ...sections]
	};
}

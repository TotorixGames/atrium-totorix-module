import { plugin } from '../db';

// Session-Zeit in Stunden-Scheiben (Berliner Ortszeit). Sessions auf 24h gekappt, offene nur wenn < 24h alt
// (ältere offene Sessions und Start-1970-Einträge sind Datenmüll).
const slices = (ids: string[], days: number) => plugin`
	with s as (
		select player_id, session_start as st,
			least(coalesce(session_end, case when session_start > now() - interval '24 hours' then now()::timestamp end), session_start + interval '24 hours') as en
		from player_srv_player_sessions
		where player_id = any(${ids}::uuid[]) and session_start > now() - make_interval(days => ${days})
	)
	select player_id, (h at time zone 'UTC') at time zone 'Europe/Berlin' as lh,
		extract(epoch from least(en, h + interval '1 hour') - greatest(st, h)) as secs
	from s, generate_series(date_trunc('hour', st), en, interval '1 hour') as h
	where en > st`;

/** Spielzeit in Minuten pro Berliner Kalendertag (YYYY-MM-DD) je Spieler. */
export async function dailyMinutes(ids: string[], days: number) {
	if (!ids.length) return {} as Record<string, Record<string, number>>;
	const rows = await plugin<{ player_id: string; d: string; m: number }[]>`
		select player_id, to_char(lh, 'YYYY-MM-DD') as d, round(sum(secs) / 60)::int as m
		from (${slices(ids, days)}) x group by 1, 2`;
	const out: Record<string, Record<string, number>> = {};
	for (const r of rows) (out[r.player_id] ??= {})[r.d] = r.m;
	return out;
}

/** Minuten je Wochentag (0 = Mo) × Stunde, letzte `days` Tage. */
export async function hourMatrix(id: string, days: number) {
	const rows = await plugin<{ dow: number; hr: number; m: number }[]>`
		select extract(isodow from lh)::int - 1 as dow, extract(hour from lh)::int as hr, round(sum(secs) / 60)::int as m
		from (${slices([id], days)}) x group by 1, 2`;
	const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
	for (const r of rows) grid[r.dow]![r.hr] = r.m;
	return grid;
}

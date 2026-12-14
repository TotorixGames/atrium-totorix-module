import { apiFetch } from '$lib/sdk/client';
import { BASE } from '../shared/format';

// Server liefert Dates als ISO-Strings; die übernommenen Komponenten rechnen mit Date-Objekten.
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
export const revive = (v: unknown): unknown =>
	typeof v === 'string' && ISO.test(v)
		? new Date(v)
		: Array.isArray(v)
			? v.map(revive)
			: v && typeof v === 'object'
				? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]))
				: v;

/** GET eines Modul-Endpunkts, `path` relativ zu `/api/v1/modules/totorix` inkl. Query. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const load = async <T = any>(path: string) => revive(await apiFetch(BASE + path)) as T;

/** Zeilen kommen ungetypt aus fremden Datenbanken (Spalten je Instanz verschieden) – bewusst offen. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = any;

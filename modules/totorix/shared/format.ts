export const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

// Feste Zone, damit SSR (Container) und Browser identisch rendern.
const dtf = new Intl.DateTimeFormat('de-DE', {
	dateStyle: 'medium',
	timeStyle: 'short',
	timeZone: 'Europe/Berlin'
});
const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

export const toDate = (v: Date | string | number | null | undefined) =>
	v == null ? null : v instanceof Date ? v : new Date(v);
export const dt = (v: Date | string | number | null | undefined) => {
	const d = toDate(v);
	return d && !isNaN(+d) ? dtf.format(d) : '–';
};
export const num = (v: number | string | null | undefined) =>
	v == null || v === '' ? '–' : nf.format(Number(v));

export function duration(ms: number | null | undefined) {
	if (ms == null || ms < 0) return '–';
	const m = Math.floor(ms / 60000),
		d = Math.floor(m / 1440),
		h = Math.floor((m % 1440) / 60);
	if (d) return `${d}d ${h}h`;
	if (h) return `${h}h ${m % 60}m`;
	return m ? `${m}m` : `${Math.round(ms / 1000)}s`;
}

export function ago(v: Date | string | number | null | undefined) {
	const d = toDate(v);
	if (!d) return '–';
	const s = (Date.now() - +d) / 1000;
	if (s < 60) return 'gerade eben';
	if (s < 3600) return `vor ${Math.floor(s / 60)} min`;
	if (s < 86400) return `vor ${Math.floor(s / 3600)} h`;
	return `vor ${Math.floor(s / 86400)} Tagen`;
}

// Epoch-Millis in Pantheon-JSON (…_at, timestamp) als Datum erkennen.
export const isEpochMs = (k: string, v: unknown) =>
	typeof v === 'number' && v > 1e12 && v < 1e13 && /(_at|timestamp|cooldown|seen)/i.test(k);

// Links innerhalb des Moduls; Skins kommen über den eigenen Proxy (CSP erlaubt keine fremden Bilder).
export const BASE = '/modules/totorix';
export const API = `/api/v1${BASE}`;
export const playerHref = (id: string, tab = '') => `${BASE}/players/${id}${tab ? '/' + tab : ''}`;
export const recHref = (kind: string, ...id: (string | number)[]) =>
	`${BASE}/r?k=${kind}&id=${encodeURIComponent(id.join('/'))}`;
/** Gesamt-Log um einen Zeitpunkt, optional auf einen Spieler gefiltert. */
export const logHref = (t: Date | string | number, player?: string | null) =>
	`${BASE}/log?t=${encodeURIComponent(toDate(t)?.toISOString() ?? '')}${player ? `&player=${player}` : ''}`;
export const searchHref = (q: string) => `${BASE}/search?q=${encodeURIComponent(q)}`;
export const headUrl = (id: string, scale = 8) => `${API}/skin/face/${id}?scale=${scale}`;
export const bustUrl = (id: string) => `${API}/skin/bust/${id}`;

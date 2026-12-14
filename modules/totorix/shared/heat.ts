// Sequentielle Ein-Farben-Skala (Blau): wenig = gedämpft, viel = kräftig.
// Stufe 0 = Themenfarbe „muted“, damit es hell wie dunkel passt.
export const HEAT = ['var(--muted)', '#173452', '#1d5a94', '#2a7fd4', '#6db0f5'];

/** Tages-Spielzeit in Minuten → Stufe 0–4 (0 / <30m / <1h / <3h / ≥3h). */
export const dayLevel = (m = 0) => (m <= 0 ? 0 : m < 30 ? 1 : m < 60 ? 2 : m < 180 ? 3 : 4);

/** Relativ zum Maximum, z. B. für Wochentag × Stunde. */
export const relLevel = (v: number, max: number) =>
	v <= 0 || max <= 0 ? 0 : Math.min(4, 1 + Math.floor((v / max) * 3.999));

export const mins = (m = 0) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
export const dayLabel = (key: string) =>
	new Date(key + 'T12:00:00Z').toLocaleDateString('de-DE', {
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		year: '2-digit',
		timeZone: 'UTC'
	});

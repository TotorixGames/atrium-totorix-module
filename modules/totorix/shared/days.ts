/** Die letzten `days` Berliner Kalendertage als YYYY-MM-DD, ältester zuerst. */
export function dayKeys(days: number, now = new Date()) {
	const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(now); // en-CA = YYYY-MM-DD
	const t = Date.parse(today + 'T00:00:00Z'); // in UTC weiterrechnen: keine Zeitumstellung
	return Array.from({ length: days }, (_, i) =>
		new Date(t - (days - 1 - i) * 86400000).toISOString().slice(0, 10)
	);
}

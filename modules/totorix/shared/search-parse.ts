// Ordnet eine freie Sucheingabe ein, ohne DB-Zugriff.
export type Hit = {
	group: string;
	title: string;
	subtitle?: string;
	href: string;
	player?: string;
};
export type Parsed = {
	raw: string;
	uuids: string[]; // alle in der Eingabe gefundenen UUIDs, normalisiert (lowercase, mit Bindestrichen)
	number: number | null; // reine Ganzzahl
	tebex: string | null; // tbx-… Transaktions-ID
	text: string; // getrimmte Eingabe für Namens-/ID-Suche
};

const DASHED = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const BARE = /(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])/gi;

export const dashUuid = (h: string) =>
	`${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`.toLowerCase();

export function parseQuery(input: string): Parsed {
	const text = input.trim();
	const found = new Set<string>();
	for (const m of text.matchAll(DASHED)) found.add(m[0].toLowerCase());
	for (const m of text.replace(DASHED, ' ').matchAll(BARE)) found.add(dashUuid(m[0]));
	const tebex = text.match(/tbx-[0-9a-z]+-[0-9a-z]+/i)?.[0].toLowerCase() ?? null;
	const number = /^\d{1,15}$/.test(text) ? Number(text) : null;
	return { raw: input, uuids: [...found], number, tebex, text };
}

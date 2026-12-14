export const PAGE = 50;
export const pageOf = (q: URLSearchParams) => Math.max(0, Math.min(10000, Number(q.get('p')) || 0));
// Eine Zeile mehr holen, um "Weiter" ohne count(*) anzeigen zu können.
export const slice = <T>(rows: T[]) => ({ rows: rows.slice(0, PAGE), hasMore: rows.length > PAGE });

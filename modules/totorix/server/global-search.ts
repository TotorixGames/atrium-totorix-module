// Quelle für die Atrium-Befehlspalette (Strg+K): Spieler, IDs, Sessions, Strafen …
import type { SearchHit } from '$lib/sdk/types/search';
import { connect, PERM } from '../db';
import { search } from './search';

export const searchProvider = {
	permission: PERM.view,
	run: async (_ctx: unknown, query: string, limit: number): Promise<SearchHit[]> => {
		await connect();
		const { hits } = await search(query);
		return hits
			.filter((h) => h.group !== 'Vorkommen' && h.group !== 'Erwähnt in')
			.slice(0, limit)
			.map((h) => ({
				id: h.href,
				title: h.title,
				subtitle: h.group === 'Spieler' ? h.subtitle?.split(' · ')[0] : h.subtitle,
				href: h.href,
				icon: h.group === 'Spieler' ? 'user' : 'database-backup',
				type: h.group
			}));
	}
};

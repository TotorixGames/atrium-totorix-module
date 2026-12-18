import type { ModuleUi } from '$lib/sdk/types/module-ui';

const player = () => import('./pages/PlayerPage.svelte');

export default {
	routes: {
		'': () => import('./pages/OverviewPage.svelte'),
		players: () => import('./pages/PlayersPage.svelte'),
		'players/:id': player,
		'players/:id/:tab': player,
		chat: () => import('./pages/ChatPage.svelte'),
		items: () => import('./pages/ItemsPage.svelte'),
		crates: () => import('./pages/CratesPage.svelte'),
		economy: () => import('./pages/EconomyPage.svelte'),
		server: () => import('./pages/ServerPage.svelte'),
		log: () => import('./pages/LogPage.svelte'),
		help: () => import('./pages/HelpPage.svelte'),
		punishments: () => import('./pages/PunishmentsPage.svelte'),
		search: () => import('./pages/SearchPage.svelte'),
		r: () => import('./pages/RecordPage.svelte')
	}
} satisfies ModuleUi;

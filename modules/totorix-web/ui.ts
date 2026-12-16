import type { ModuleUi } from '$lib/sdk/types/module-ui';

export default {
	routes: {
		'': () => import('./pages/PostsPage.svelte'),
		'posts/:id': () => import('./pages/PostEditorPage.svelte'),
		changelog: () => import('./pages/ChangelogPage.svelte'),
		features: () => import('./pages/FeaturesPage.svelte'),
		purchases: () => import('./pages/PurchasesPage.svelte'),
		profiles: () => import('./pages/ProfilesPage.svelte')
	}
} satisfies ModuleUi;

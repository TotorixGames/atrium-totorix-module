<script lang="ts">
	import { page } from '$app/state';
	import { LinkTabs } from '$lib/components/layout';
	import { can } from '$lib/sdk/client';
	import { BASE, PERM } from '../schemas';

	/** Areas of the module by permission: Blog | Changelog | Features | Käufe | Profile */
	const permissions = $derived((page.data.permissions ?? []) as string[]);
	const tabs = $derived([
		...(can(permissions, PERM.contentManage)
			? [
					{ label: 'Blog', href: BASE },
					{ label: 'Changelog', href: `${BASE}/changelog` },
					{ label: 'Gameplay-Features', href: `${BASE}/features` }
				]
			: []),
		...(can(permissions, PERM.purchasesView)
			? [
					{ label: 'Käufe', href: `${BASE}/purchases` },
					{ label: 'Profile', href: `${BASE}/profiles` }
				]
			: [])
	]);
</script>

{#if tabs.length > 1}
	<LinkTabs {tabs} label="Bereiche von Website & Store" />
{/if}

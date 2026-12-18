<script lang="ts">
	// Rahmen jeder Modulseite: Titel, Bereichsnavigation, Suche über alle IDs, Hover-Vorschau, Tabellenstil.
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { LinkTabs, PageHeader, PageTitle } from '$lib/components/layout';
	import { Input } from '$lib/components/ui/input';
	import { BASE, searchHref } from '../../shared/format';
	import HoverCard from './HoverCard.svelte';
	import { Switch } from '$lib/components/ui/switch';
	import { dev, setDev } from '../devmode.svelte';

	let { title, description, children }: { title: string; description?: string; children: Snippet } =
		$props();

	const tabs = [
		{ label: 'Übersicht', href: BASE, icon: 'layout-dashboard' },
		{ label: 'Spieler', href: `${BASE}/players`, icon: 'users' },
		{ label: 'Wirtschaft', href: `${BASE}/economy`, icon: 'chart-bar' },
		{ label: 'Chat', href: `${BASE}/chat`, icon: 'mail' },
		{ label: 'Log', href: `${BASE}/log`, icon: 'history' },
		{ label: 'Strafen', href: `${BASE}/punishments`, icon: 'shield' },
		{ label: 'Crates', href: `${BASE}/crates`, icon: 'box' },
		{ label: 'Item-Preise', href: `${BASE}/items`, icon: 'shopping-basket' },
		{ label: 'Server', href: `${BASE}/server`, icon: 'globe' },
		{ label: 'Hilfe', href: `${BASE}/help`, icon: 'file-text' }
	];
	let q = $state('');
</script>

<PageTitle {title} />
<PageHeader {title} {description}>
	{#snippet actions()}
		<label
			class="flex items-center gap-2 text-xs whitespace-nowrap text-muted-foreground"
			title="Zeigt zusätzlich Rohwerte, IDs und Tabellen-Namen (für Entwickler)"
		>
			<Switch size="sm" checked={dev.on} onCheckedChange={setDev} />
			Technische Details
		</label>
		<form
			class="w-80 max-w-full"
			onsubmit={(e) => {
				e.preventDefault();
				if (q.trim()) goto(searchHref(q.trim()));
			}}
		>
			<Input
				bind:value={q}
				type="search"
				aria-label="Suche über alle IDs"
				placeholder="Name, UUID, Grant-ID, tbx-…, Session-Nr …"
			/>
		</form>
	{/snippet}
</PageHeader>
<div class="mb-6"><LinkTabs {tabs} label="Totorix-Bereiche" /></div>

<div class="tx">{@render children()}</div>
<HoverCard />

<style>
	.tx :global(table.data) {
		width: 100%;
		text-align: left;
		font-size: 0.875rem;
	}
	.tx :global(table.data th) {
		border-bottom: 1px solid var(--border);
		padding: 0.5rem 0.75rem;
		font-size: 0.75rem;
		font-weight: 500;
		white-space: nowrap;
		color: var(--muted-foreground);
	}
	.tx :global(table.data td) {
		border-bottom: 1px solid color-mix(in oklab, var(--border) 60%, transparent);
		padding: 0.5rem 0.75rem;
		vertical-align: top;
	}
	.tx :global(table.data tr:last-child td) {
		border-bottom: 0;
	}
	.tx :global(a.link) {
		color: var(--primary);
	}
	.tx :global(a.link:hover) {
		text-decoration: underline;
	}
</style>

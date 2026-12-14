<script lang="ts">
	import type { Row } from './api';
	import { goto } from '$app/navigation';
	import Hits from './components/Hits.svelte';
	// Eindeutiger Treffer → direkt dorthin (ersetzt den Verlaufseintrag der Suche).
	const follow = (href: string | null) => () => void (href && goto(href, { replaceState: true }));
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
</script>

<Shell title="Suche">
	<View api="/search">
		{#snippet children(data: Row)}
			<p
				{@attach follow(data.redirect)}
				class="mb-6 font-mono text-sm break-all text-muted-foreground"
			>
				{data.q}
			</p>
			{#if data.errors.length}<p
					class="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
				>
					Teilweise fehlgeschlagen: {data.errors.join(' · ')}
				</p>{/if}
			{#if data.hits.length}
				<div class="rounded-xl border bg-card p-2"><Hits hits={data.hits} /></div>
			{:else}
				<p class="text-muted-foreground">Nichts gefunden.</p>
			{/if}
		{/snippet}
	</View>
</Shell>

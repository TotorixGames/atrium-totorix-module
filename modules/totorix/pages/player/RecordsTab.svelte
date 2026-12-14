<script lang="ts">
	import type { Row } from '../api';
	import { dt } from '../../shared/format';
	import Val from '../components/Val.svelte';
	let { player }: { player: Row } = $props();
	import View from '../components/View.svelte';
</script>

<View api="/players/{player.id}/records">
	{#snippet children(data: Row)}
		{#each data.records as r (r.namespace)}
			<div class="rounded-xl border bg-card mb-4">
				<div class="flex items-baseline justify-between px-5 py-4">
					<h2 class="font-mono font-semibold">{r.namespace}</h2>
					<span class="text-xs text-muted-foreground">v{r.version} · {dt(r.updated_at)}</span>
				</div>
				<table class="data">
					<thead><tr><th class="w-1/3">Key</th><th>Value</th></tr></thead>
					<tbody>
						{#each Object.entries(r.data ?? {}) as [k, v] (k)}
							<tr
								><td class="font-mono text-xs">{k}</td><td class="font-mono text-xs"
									><Val {v} {k} /></td
								></tr
							>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="text-muted-foreground">Keine Pantheon-Records für diesen Spieler.</p>
		{/each}
	{/snippet}
</View>

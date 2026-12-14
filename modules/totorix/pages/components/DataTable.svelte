<script lang="ts">
	import Val from './Val.svelte';
	let { rows, columns }: { rows: Record<string, unknown>[]; columns?: string[] } = $props();
	const cols = $derived(columns ?? Object.keys(rows[0] ?? {}));
</script>

{#if rows.length}
	<div class="overflow-x-auto">
		<table class="data">
			<thead
				><tr
					>{#each cols as c (c)}<th>{c}</th>{/each}</tr
				></thead
			>
			<tbody>
				{#each rows as r, i (i)}<tr
						>{#each cols as c (c)}<td><Val v={r[c]} k={c} /></td>{/each}</tr
					>{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p class="p-4 text-sm text-muted-foreground">Keine Einträge.</p>
{/if}

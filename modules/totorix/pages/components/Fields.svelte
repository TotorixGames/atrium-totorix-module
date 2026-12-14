<script lang="ts">
	import Val from './Val.svelte';
	let { data }: { data: Record<string, unknown> } = $props();
</script>

<dl class="divide-y divide-border/60">
	{#each Object.entries(data) as [k, v] (k)}
		<div class="grid grid-cols-[minmax(8rem,14rem)_1fr] gap-4 px-4 py-2.5 text-sm">
			<dt class="text-muted-foreground">{k}</dt>
			<dd class="min-w-0 font-mono text-xs leading-5"><Val {v} {k} /></dd>
		</div>
	{/each}
</dl>

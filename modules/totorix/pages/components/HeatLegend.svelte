<script lang="ts">
	import { HEAT } from '../../shared/heat';
	let { labels = ['0', '<30m', '<1h', '<3h', '≥3h'] }: { labels?: string[] } = $props();
</script>

<div class="flex items-center gap-1 text-[11px] text-muted-foreground">
	{#each HEAT as c, i (c)}<span class="size-2.5 rounded-sm" style="background:{c}" title={labels[i]}
		></span>{/each}
	<span class="ml-1">{labels[0]} → {labels.at(-1)}</span>
</div>

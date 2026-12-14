<script lang="ts">
	import { HEAT, relLevel, mins } from '../../shared/heat';
	let { grid }: { grid: number[][] } = $props();
	const DOW = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
	const max = $derived(Math.max(...grid.flat()));
</script>

<div class="overflow-x-auto">
	<div
		class="grid gap-[3px]"
		style="grid-template-columns:2rem repeat(24, minmax(14px, 1fr)); min-width: 30rem"
	>
		<span></span>
		{#each Array(24) as _, h (h)}<span class="text-center text-[10px] text-muted-foreground"
				>{h % 3 === 0 ? h : ''}</span
			>{/each}
		{#each grid as row, d (d)}
			<span class="text-[11px] leading-[18px] text-muted-foreground">{DOW[d]}</span>
			{#each row as v, h (h)}
				<span
					class="h-[18px] rounded-[2px]"
					style="background:{HEAT[relLevel(v, max)]}"
					title="{DOW[d]} {h}–{h + 1} Uhr: {mins(v)}"
				></span>
			{/each}
		{/each}
	</div>
</div>

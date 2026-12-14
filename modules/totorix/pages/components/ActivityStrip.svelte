<script lang="ts">
	import { HEAT, dayLevel, mins, dayLabel } from '../../shared/heat';
	let { days, minutes = {} }: { days: string[]; minutes?: Record<string, number> } = $props();
	const total = $derived(days.reduce((a, d) => a + (minutes[d] ?? 0), 0));
	const active = $derived(days.filter((d) => minutes[d]).length);
</script>

<div
	class="flex gap-[2px]"
	role="img"
	aria-label="{active} aktive Tage, {mins(total)} in {days.length} Tagen"
>
	{#each days as d (d)}
		<span
			class="h-4 w-[5px] rounded-[1px]"
			style="background:{HEAT[dayLevel(minutes[d])]}"
			title="{dayLabel(d)}: {mins(minutes[d])}"
		></span>
	{/each}
</div>

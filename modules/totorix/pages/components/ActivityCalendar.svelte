<script lang="ts">
	// Kalender wie bei GitHub: Spalten = Wochen (Mo oben), Zellen = Tage.
	import { HEAT, dayLevel, mins, dayLabel } from '../../shared/heat';
	let { days, minutes = {} }: { days: string[]; minutes?: Record<string, number> } = $props();
	const pad = $derived((new Date(days[0] + 'T12:00:00Z').getUTCDay() + 6) % 7);
	const months = $derived(
		days.flatMap((d, i) =>
			d.endsWith('-01')
				? [
						{
							col: Math.floor((i + pad) / 7),
							label: new Date(d + 'T12:00:00Z').toLocaleDateString('de-DE', {
								month: 'short',
								timeZone: 'UTC'
							})
						}
					]
				: []
		)
	);
</script>

<div class="overflow-x-auto">
	<div class="relative mb-1 h-4 text-[11px] text-muted-foreground">
		{#each months as m (m.col)}<span class="absolute" style="left:{m.col * 14}px">{m.label}</span
			>{/each}
	</div>
	<div class="grid grid-flow-col grid-rows-7 gap-[3px]" style="width:max-content">
		{#each Array(pad) as _, i (i)}<span class="size-[11px]"></span>{/each}
		{#each days as d (d)}
			<span
				class="size-[11px] rounded-[2px]"
				style="background:{HEAT[dayLevel(minutes[d])]}"
				title="{dayLabel(d)}: {mins(minutes[d])}"
			></span>
		{/each}
	</div>
</div>

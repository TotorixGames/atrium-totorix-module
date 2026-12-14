<script lang="ts">
	import type { Hit } from '../../shared/search-parse';
	import { headUrl } from '../../shared/format';

	let {
		hits,
		active = -1,
		onhover
	}: { hits: Hit[]; active?: number; onhover?: (i: number) => void } = $props();
	const groups = $derived(
		Object.entries(
			Object.groupBy(
				hits.map((h, i) => ({ ...h, i })),
				(h) => h.group
			)
		)
	);
</script>

{#each groups as [group, items] (group)}
	<div class="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{group}</div>
	{#each items ?? [] as h (h.href)}
		<a
			href={h.href}
			data-index={h.i}
			class="flex items-center gap-3 rounded-lg px-2 py-2 text-sm {h.i === active
				? 'bg-muted'
				: 'hover:bg-muted/60'}"
			onmousemove={() => onhover?.(h.i)}
		>
			{#if h.player}
				<img
					src={headUrl(h.player, 4)}
					alt=""
					class="size-7 shrink-0 rounded bg-muted"
					loading="lazy"
				/>
			{:else}
				<span
					class="grid size-7 shrink-0 place-items-center rounded bg-muted text-xs text-muted-foreground"
					>{group.slice(0, 2)}</span
				>
			{/if}
			<span class="min-w-0 flex-1">
				<span class="block truncate">{h.title}</span>
				{#if h.subtitle}<span class="block truncate font-mono text-xs text-muted-foreground"
						>{h.subtitle}</span
					>{/if}
			</span>
		</a>
	{/each}
{/each}

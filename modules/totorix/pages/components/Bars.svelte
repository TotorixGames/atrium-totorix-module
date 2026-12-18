<script lang="ts" generics="T">
	// Horizontale Balken (HTML statt SVG, damit lange Beschriftungen umbrechen): Name, Balken relativ zum größten Betrag, Wert.
	import type { Snippet } from 'svelte';
	import { num } from '../../shared/format';
	let {
		items,
		value,
		name,
		after,
		color = 'bg-primary/70',
		empty = 'Keine Daten.'
	}: {
		items: T[];
		value: (x: T) => number;
		name: Snippet<[T]>;
		after?: Snippet<[T]>;
		color?: string;
		empty?: string;
	} = $props();
	const max = $derived(Math.max(1, ...items.map((x) => Math.abs(value(x)))));
</script>

<ul class="space-y-2.5">
	{#each items as x, i (i)}
		<li class="text-sm">
			<div class="flex items-baseline justify-between gap-3">
				<span class="min-w-0 break-words">{@render name(x)}</span>
				<span class="shrink-0 tabular-nums">{num(Math.round(value(x)))}{@render after?.(x)}</span>
			</div>
			<div class="mt-1 h-2 rounded-full bg-muted">
				<div
					class="h-2 rounded-full {color}"
					style="width:{Math.max(1, (Math.abs(value(x)) / max) * 100)}%"
				></div>
			</div>
		</li>
	{:else}
		<li class="text-sm text-muted-foreground">{empty}</li>
	{/each}
</ul>

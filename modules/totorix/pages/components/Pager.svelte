<script lang="ts">
	import { page } from '$app/state';
	let { p, hasMore, total }: { p: number; hasMore: boolean; total?: number } = $props();
	const href = (n: number) => {
		const u = new URL(page.url.href);
		u.searchParams.set('p', String(n));
		return u.pathname + u.search;
	};
</script>

<div class="flex items-center gap-3 px-3 py-2 text-sm text-muted-foreground">
	<span
		>Seite {p + 1}{#if total !== undefined}
			· {total.toLocaleString('de-DE')} Einträge{/if}</span
	>
	<span class="ml-auto"></span>
	{#if p > 0}<a class="link" href={href(p - 1)} data-sveltekit-noscroll>← Zurück</a>{/if}
	{#if hasMore}<a class="link" href={href(p + 1)} data-sveltekit-noscroll>Weiter →</a>{/if}
</div>

<script lang="ts">
	// Text, in dem jede UUID zur Suche verlinkt.
	import { UUID_RE, API, searchHref } from '../../shared/format';
	let { text }: { text: string } = $props();
	const parts = $derived(text.split(new RegExp(`(${UUID_RE.source})`, 'gi')));
</script>

{#each parts as p, i (i)}{#if i % 2}<a
			class="link font-mono text-xs whitespace-nowrap"
			href={searchHref(p)}
			data-preview="{API}/preview?q={p}">{p}</a
		>{:else}{p}{/if}{/each}

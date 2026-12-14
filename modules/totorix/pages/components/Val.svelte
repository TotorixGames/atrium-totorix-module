<script lang="ts">
	import When from './When.svelte';
	import { isEpochMs } from '../../shared/format';
	import Linkified from './Linkified.svelte';
	let { v, k = '' }: { v: unknown; k?: string } = $props();
</script>

{#if v === null || v === undefined}<span class="text-muted-foreground/70">–</span>
{:else if v instanceof Date}<When {v} />
{:else if isEpochMs(k, v)}<When v={v as number} />
{:else if typeof v === 'boolean'}<span
		class={v ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}
		>{v ? 'ja' : 'nein'}</span
	>
{:else if typeof v === 'object'}<pre
		class="max-w-xl overflow-x-auto font-mono text-xs whitespace-pre-wrap text-foreground/80"><Linkified
			text={JSON.stringify(v, null, 2)}
		/></pre>
{:else}<span class="break-all"><Linkified text={String(v)} /></span>{/if}

<script lang="ts">
	import { dev } from '../devmode.svelte';
	import Linkified from './Linkified.svelte';
	// Klartext für alle; der Rohwert steht im Tooltip und bei „Technische Details“ darunter.
	let { text, raw }: { text: string; raw?: string | null } = $props();
	const differs = $derived(!!raw && raw !== text);
</script>

<span title={differs ? raw : undefined}>{text}</span>{#if dev.on && differs}<span
		class="block font-mono text-[11px] break-all text-muted-foreground"
		><Linkified text={raw ?? ''} /></span
	>{/if}

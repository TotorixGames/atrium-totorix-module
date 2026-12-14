<script lang="ts">
	import { dt, logHref, toDate } from '../../shared/format';
	// Zeitpunkt als Link ins Gesamt-Log (optional auf einen Spieler gefiltert).
	let {
		v,
		player = null,
		text
	}: {
		v: Date | string | number | null | undefined;
		player?: string | null;
		text?: string;
	} = $props();
	const d = $derived(toDate(v));
</script>

{#if d && !isNaN(+d)}<a
		class="whitespace-nowrap underline-offset-2 hover:text-primary hover:underline"
		href={logHref(d, player)}
		title="Gesamt-Log um diesen Zeitpunkt{player ? ' (nur dieser Spieler)' : ''}">{text ?? dt(d)}</a
	>{:else}<span class="text-muted-foreground/70">–</span>{/if}

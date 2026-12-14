<script lang="ts">
	import type { Row } from '../api';
	import { dt, headUrl, playerHref, recHref } from '../../shared/format';
	let { rows, showPlayer = false }: { rows: Row[]; showPlayer?: boolean } = $props();
</script>

<div class="overflow-x-auto">
	<table class="data">
		<thead
			><tr
				><th>Zeit</th>{#if showPlayer}<th>Spieler</th>{/if}<th>Crate</th><th>Seltenheit</th><th
					>Belohnungen</th
				></tr
			></thead
		>
		<tbody>
			{#each rows as o (o.id)}
				<tr>
					<td class="whitespace-nowrap"
						><a class="link" href={recHref('doc', 'crates:openings', o.id)} title={o.id}
							>{dt(o.data.opened_at)}</a
						></td
					>
					{#if showPlayer}<td
							><a href={playerHref(o.data.player)} title={o.data.player}
								><img
									src={headUrl(o.data.player, 3)}
									alt=""
									class="size-6 rounded bg-muted"
									loading="lazy"
								/></a
							></td
						>{/if}
					<td>{o.data.crate}</td>
					<td class="text-muted-foreground">{o.data.rarity}</td>
					<td class="text-xs">{(o.data.rewards ?? []).join(', ')}</td>
				</tr>
			{:else}<tr><td class="text-muted-foreground">Keine Openings.</td></tr>{/each}
		</tbody>
	</table>
</div>

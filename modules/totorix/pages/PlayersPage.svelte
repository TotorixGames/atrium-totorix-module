<script lang="ts">
	import type { Row } from './api';
	import { SearchInput } from '$lib/components/layout';
	import { headUrl, ago, duration, num, dt, playerHref } from '../shared/format';
	import ActivityStrip from './components/ActivityStrip.svelte';
	import HeatLegend from './components/HeatLegend.svelte';
	import Pager from './components/Pager.svelte';

	const SORTS = [
		['last', 'Zuletzt online'],
		['new', 'Neueste'],
		['playtime', 'Spielzeit'],
		['coins', 'Coins']
	] as const;
	const href = (sort: string, q: string | null) =>
		`?sort=${sort}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
</script>

<Shell
	title="Spieler"
	description="Alle Spieler. Name anklicken für das Profil; die Balken zeigen, an welchen Tagen jemand gespielt hat (dunkler = länger)."
>
	<View api="/players">
		{#snippet children(data: Row)}
			<div class="mb-4 flex flex-wrap items-center gap-3">
				<div class="flex-1">
					<SearchInput
						param="q"
						resetParams={['p']}
						placeholder="Name filtern…"
						label="Name filtern"
					/>
				</div>
				<div class="flex gap-1">
					{#each SORTS as [k, label] (k)}
						<a
							href={href(k, data.q)}
							class="rounded-lg px-3 py-1.5 text-sm {data.sort === k
								? 'bg-muted text-foreground'
								: 'text-muted-foreground hover:text-foreground'}">{label}</a
						>
					{/each}
				</div>
			</div>

			<div class="rounded-xl border bg-card">
				<div class="overflow-x-auto">
					<table class="data">
						<thead>
							<tr>
								<th>Spieler</th><th>Rang</th><th class="text-right">Spielzeit</th><th
									class="text-right">Coins</th
								><th>Erster Join</th><th>Zuletzt</th>
								<th
									><div class="flex items-center justify-between gap-4">
										Aktivität {data.days.length} Tage <HeatLegend />
									</div></th
								>
							</tr>
						</thead>
						<tbody>
							{#each data.players as pl (pl.player_id)}
								<tr class="hover:bg-muted/60">
									<td>
										<a href={playerHref(pl.player_id)} class="flex items-center gap-2.5">
											<img
												src={headUrl(pl.player_id, 3)}
												alt=""
												class="size-6 rounded bg-muted"
												loading="lazy"
											/>
											<span class="font-medium">{pl.name}</span>
											{#if pl.online}<span class="size-2 rounded-full bg-emerald-500" title="online"
												></span>{/if}
										</a>
									</td>
									<td class="text-xs text-muted-foreground">{pl.group ?? '–'}</td>
									<td class="text-right tabular-nums">{duration(pl.playtime_millis)}</td>
									<td class="text-right tabular-nums">{num(pl.coins)}</td>
									<td
										class="text-xs whitespace-nowrap text-muted-foreground"
										title={dt(pl.first_seen)}>{ago(pl.first_seen)}</td
									>
									<td
										class="text-xs whitespace-nowrap text-muted-foreground"
										title={dt(pl.last_seen)}>{pl.online ? 'jetzt' : ago(pl.last_seen)}</td
									>
									<td><ActivityStrip days={data.days} minutes={pl.activity} /></td>
								</tr>
							{:else}
								<tr><td colspan="7" class="text-muted-foreground">Keine Spieler gefunden.</td></tr>
							{/each}
						</tbody>
					</table>
				</div>
				<Pager p={data.p} hasMore={data.hasMore} total={data.total} />
			</div>
		{/snippet}
	</View>
</Shell>

<script lang="ts">
	import When from '../components/When.svelte';
	import type { Row } from '../api';
	import {
		bustUrl,
		dt,
		duration,
		num,
		headUrl,
		playerHref,
		recHref,
		API
	} from '../../shared/format';
	import { mins } from '../../shared/heat';
	import Fields from '../components/Fields.svelte';
	import DataTable from '../components/DataTable.svelte';
	import ActivityCalendar from '../components/ActivityCalendar.svelte';
	import HourHeatmap from '../components/HourHeatmap.svelte';
	import HeatLegend from '../components/HeatLegend.svelte';
	import View from '../components/View.svelte';
	import LineChart from '../components/LineChart.svelte';

	let { player }: { player: Row } = $props();
	const PTYPE = ['Ban', 'Mute', 'Warn', 'Kick'];
	const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
	/** Minuten der letzten `n` Tage aus der Tagesliste (älteste zuerst). */
	const lastDays = (days: string[], daily: Record<string, number>, n: number) =>
		days.slice(-n).reduce((a, d) => a + (daily[d] ?? 0), 0);
</script>

<View api="/players/{player.id}/overview" query={false}>
	{#snippet children(data: Row)}
		{@const s = data.summary}
		{@const daily = data.activity.daily}
		<div class="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
			{#each [['Letzte 7 Tage', mins(lastDays(data.activity.days, daily, 7))], ['Letzte 30 Tage', mins(lastDays(data.activity.days, daily, 30))], ['Aktive Tage (1 J.)', num(Object.keys(daily).length)], ['Sessions', num(s.sessions)], ['Ø Session', duration(s.avg_ms)], ['Lieblingsserver', s.servers[0]?.server_name ?? '–'], ['Verschiedene IPs', num(s.ips)], ['Tebex-Bestellungen', s.tebex ? [num(s.tebex.orders.length), ...Object.entries(s.tebex.totals).map(([c, v]) => `${num(v as number)} ${c}`)].join(' · ') : '–']] as [label, v] (label)}
				<div class="rounded-xl border bg-card px-4 py-3">
					<div class="text-xs text-muted-foreground">{label}</div>
					<div class="truncate font-semibold tabular-nums" title={String(v)}>{v}</div>
				</div>
			{/each}
		</div>

		<!-- Eigener View: der Verlauf lädt parallel und hält die Übersicht nicht auf. -->
		<View api="/players/{player.id}/transactions?c=coins" query={false}>
			{#snippet children(tx: Row)}
				<div class="mb-6 rounded-xl border bg-card p-5">
					<div class="mb-3 flex items-baseline justify-between gap-3">
						<h2 class="font-semibold">Kontostand-Verlauf Coins</h2>
						<a
							class="text-sm text-muted-foreground hover:text-foreground"
							href={playerHref(player.id, 'transactions')}>Alle Währungen & Buchungen →</a
						>
					</div>
					<LineChart points={tx.points} label="Coins" hourly={tx.hourly} />
				</div>
			{/snippet}
		</View>

		<div class="grid gap-6 lg:grid-cols-[3fr_2fr]">
			<div class="overflow-hidden rounded-xl border bg-card">
				<div
					class="flex items-end justify-center bg-gradient-to-b from-muted/60 to-transparent px-5 pt-4"
				>
					<img src={bustUrl(player.id)} alt="Skin von {player.name}" class="h-56" />
				</div>
				<Fields
					data={{
						Rang: player.group ?? null,
						Gruppen:
							player.groups
								.map((g: Row) => g.name + (g.expiry ? ` (bis ${dt(g.expiry * 1000)})` : ''))
								.join(', ') || null,
						'Letzter Host': player.last?.hostname ?? null,
						'Letzte Session': player.last?.session_id ?? null,
						Protokoll: player.last?.protocol_version ?? null,
						'Frühere Namen': data.names.join(', ') || null,
						'Meiste Spielzeit auf':
							s.servers.map((x: Row) => `${x.server_name} (${duration(x.ms)})`).join(', ') || null
					}}
				/>
			</div>

			<div class="flex flex-col gap-6">
				<div class="rounded-xl border bg-card">
					<div class="flex items-center justify-between px-5 py-4">
						<h2 class="font-semibold">Letzte Sessions</h2>
						<a
							class="text-sm text-muted-foreground hover:text-foreground"
							href={playerHref(player.id, 'sessions')}>Alle →</a
						>
					</div>
					{#each data.sessions as x (x.session_id)}
						<a
							href={recHref('session', x.session_id)}
							class="flex items-center justify-between border-t border-border/60 px-5 py-2.5 hover:bg-muted/60"
						>
							<div>
								<div class="text-sm"><When v={x.session_start} player={player.id} /></div>
								<div class="text-xs text-muted-foreground">
									#{x.session_id} · {x.hostname ?? '–'} · v{x.protocol_version}
								</div>
							</div>
							{#if x.session_end}
								<span class="rounded-md border px-2 py-0.5 text-xs"
									>{duration(+x.session_end - +x.session_start)}</span
								>
							{:else}
								<span
									class="rounded-md border border-emerald-600/50 px-2 py-0.5 text-xs text-emerald-600 dark:text-emerald-400"
									>Aktiv</span
								>
							{/if}
						</a>
					{:else}
						<p class="px-5 pb-4 text-sm text-muted-foreground">Keine Sessions.</p>
					{/each}
				</div>

				<div class="rounded-xl border bg-card">
					<div class="flex items-center justify-between px-5 py-4">
						<h2 class="font-semibold">Gleiche IP wie andere Accounts</h2>
						<a
							class="text-sm text-muted-foreground hover:text-foreground"
							href={playerHref(player.id, 'connections')}>Details →</a
						>
					</div>
					{#each s.alts ?? [] as a (a.player_id)}
						<a
							href={playerHref(a.player_id)}
							data-preview="{API}/preview?q={a.player_id}"
							class="flex items-center gap-3 border-t border-border/60 px-5 py-2 hover:bg-muted/60"
						>
							<img
								src={headUrl(a.player_id, 3)}
								alt=""
								class="size-6 rounded bg-muted"
								loading="lazy"
							/>
							<span class="flex-1 text-sm">{a.name ?? a.player_id}</span>
							{#if a.punished}<span class="text-xs text-destructive">gesperrt</span>{/if}
							<span class="text-xs text-muted-foreground"
								>{a.shared_ips} IP{a.shared_ips > 1 ? 's' : ''}</span
							>
						</a>
					{:else}
						<p class="px-5 pb-4 text-sm text-muted-foreground">
							{s.alts ? 'Keine anderen Accounts.' : 'Nicht verfügbar.'}
						</p>
					{/each}
				</div>
			</div>
		</div>

		<div class="mt-6 grid gap-6 2xl:grid-cols-[auto_minmax(0,1fr)]">
			<div class="min-w-0 rounded-xl border bg-card p-5">
				<div class="mb-3 flex items-baseline justify-between gap-6">
					<h2 class="font-semibold">Aktivität letzte 52 Wochen</h2>
					<span class="text-sm text-muted-foreground"
						>{Object.keys(daily).length} Tage aktiv · {mins(sum(daily))}</span
					>
				</div>
				<ActivityCalendar days={data.activity.days} minutes={daily} />
				<div class="mt-3"><HeatLegend /></div>
			</div>
			<div class="min-w-0 rounded-xl border bg-card p-5">
				<div class="mb-3 flex items-baseline justify-between">
					<h2 class="font-semibold">Wann spielt {player.name}?</h2>
					<HeatLegend labels={['0', '', '', '', 'max']} />
				</div>
				<HourHeatmap grid={data.activity.hours} />
			</div>
		</div>

		<div class="mt-6 flex flex-col gap-6">
			<div class="rounded-xl border bg-card">
				<div class="flex items-baseline justify-between px-5 py-4">
					<h2 class="font-semibold">
						Strafen <span class="font-normal text-muted-foreground"
							>({data.punishments.length})</span
						>
					</h2>
					<a class="link text-sm" href={playerHref(player.id, 'moderation')}>Moderation →</a>
				</div>
				<DataTable
					rows={data.punishments.map((p: Row) => ({
						'#': p.id,
						Typ: PTYPE[p.type] ?? p.type,
						Grund: p.reason,
						Von: p.operator_name ?? 'Konsole',
						Start: p.start_time,
						Ende: p.end_time ?? 'permanent',
						Aufgehoben: p.revoked_at
					}))}
				/>
			</div>
			<div class="rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">Tebex-Bestellungen</h2>
				{#if s.tebex?.orders.length}
					<div class="overflow-x-auto">
						<table class="data">
							<thead
								><tr
									><th>Bestellung</th><th>Datum</th><th>Produkte</th><th class="text-right"
										>Betrag</th
									></tr
								></thead
							>
							<tbody>
								{#each s.tebex.orders as o (o.id)}
									<tr>
										<td
											><a
												class="link font-mono text-xs"
												href={recHref('doc', 'pantebex:orders', o.id)}>{o.id}</a
											></td
										>
										<td class="text-xs whitespace-nowrap">{o.date ? dt(o.date) : '–'}</td>
										<td class="text-xs">{o.products ?? '–'}</td>
										<td class="text-right tabular-nums"
											>{o.amount != null ? `${num(o.amount)} ${o.currency ?? ''}` : '–'}</td
										>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{:else}
					<p class="px-5 pb-4 text-sm text-muted-foreground">Keine Bestellungen.</p>
				{/if}
			</div>
		</div>
	{/snippet}
</View>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Row } from './api';
	import { reasonText } from '../shared/explain';
	import { num, playerHref } from '../shared/format';
	import Bars from './components/Bars.svelte';
	import Human from './components/Human.svelte';
	import LineChart from './components/LineChart.svelte';
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';

	/** Größenklasse k = Zehnerpotenz des Kontostands (−1 = unter 1, 6 = ab 1 Mio.). */
	const bracket = (k: number) =>
		k < 0 ? 'unter 1' : k >= 6 ? 'ab 1 Mio.' : `${num(10 ** k)} – ${num(10 ** (k + 1) - 1)}`;
	const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)} %`);
</script>

{#snippet card(title: string, hint: string, body: Snippet)}
	<div class="rounded-xl border bg-card p-5">
		<h2 class="font-semibold">{title}</h2>
		<p class="mb-4 text-xs text-muted-foreground">{hint}</p>
		{@render body()}
	</div>
{/snippet}

<Shell
	title="Wirtschaft"
	description="Wie viel Geld im Umlauf ist, wie es sich entwickelt, wer es hat und woher es kommt. Oben eine Währung wählen."
>
	<View api="/economy">
		{#snippet children(data: Row)}
			<div class="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
				{#each data.currencies as cur (cur.k)}
					<a
						href="?c={cur.k}"
						data-sveltekit-noscroll
						aria-current={data.c === cur.k ? 'page' : undefined}
						class="rounded-xl border bg-card px-4 py-3 hover:border-foreground/30 {data.c === cur.k
							? 'border-primary ring-1 ring-primary'
							: ''}"
					>
						<div class="text-xs text-muted-foreground">{cur.label} im Umlauf</div>
						<div class="text-xl font-semibold tabular-nums">
							{num(Math.round(data.money?.[cur.k] ?? 0))}
						</div>
					</a>
				{/each}
				<div class="rounded-xl border bg-card px-4 py-3">
					<div class="text-xs text-muted-foreground">Steuerkasse</div>
					<div class="text-xl font-semibold tabular-nums">
						{data.tax ? num(Math.round(data.tax.balance)) : '–'}
					</div>
					{#if data.tax}<div class="text-xs text-muted-foreground">
							+{num(Math.round(data.tax.woche ?? 0))} in 7 Tagen · {num(data.tax.buchungen)} Buchungen
						</div>{/if}
				</div>
			</div>

			<div class="mb-6 rounded-xl border bg-card p-5">
				<div class="mb-3 flex items-baseline justify-between gap-3">
					<div>
						<h2 class="font-semibold">Verlauf: {data.label} im Umlauf</h2>
						<p class="text-xs text-muted-foreground">
							Summe aller Kontostände am Ende jedes Tages, letzte 365 Tage. Verlauf je Spieler:
							Spieler öffnen → „Transaktionen“.
						</p>
					</div>
					<span class="text-sm whitespace-nowrap text-muted-foreground"
						>aktuell <span class="font-semibold text-foreground tabular-nums"
							>{num(Math.round(data.supply))}</span
						></span
					>
				</div>
				<LineChart points={data.points} label="{data.label} gesamt" />
			</div>

			<div class="mb-6 grid gap-6 lg:grid-cols-2">
				{#snippet dist()}
					<div class="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
						{#each [['Konten mit Guthaben', num(data.stats?.holders)], ['Median', num(Math.round(data.stats?.median ?? 0))], ['Reichste 1 % besitzen', pct(data.stats?.top1)], ['Reichste 10 % besitzen', pct(data.stats?.top10)]] as [label, v] (label)}
							<div>
								<div class="text-xs text-muted-foreground">{label}</div>
								<div class="font-semibold tabular-nums">{v}</div>
							</div>
						{/each}
					</div>
					<Bars items={data.brackets} value={(b: Row) => b.n}>
						{#snippet name(b: Row)}{bracket(b.k)} {data.label}{/snippet}
						{#snippet after(b: Row)}<span class="text-xs text-muted-foreground">
								Spieler · {data.supply > 0 ? pct(Math.max(0, b.sum) / data.supply) : '–'} des Geldes</span
							>{/snippet}
					</Bars>
				{/snippet}
				{@render card(
					'Verteilung',
					'Wie viele Spieler wie viel besitzen (Kontostand in Zehnerstufen) und welcher Anteil am Geld auf diese Stufe fällt.',
					dist
				)}

				{#snippet richest()}
					<Bars items={data.top} value={(t: Row) => t.balance} color="bg-amber-500/70">
						{#snippet name(t: Row)}<a
								class="link"
								href="{playerHref(t.uuid, 'transactions')}?c={data.c}">{t.name ?? t.uuid}</a
							>{/snippet}
					</Bars>
				{/snippet}
				{@render card(
					'Reichste Spieler',
					'Klick öffnet den Kontostand-Verlauf und alle Buchungen des Spielers.',
					richest
				)}
			</div>

			<div class="grid gap-6 lg:grid-cols-2">
				{#snippet flow(sign: 1 | -1)}
					<Bars
						items={data.flows.filter((f: Row) => f.sum * sign > 0).slice(0, 8)}
						value={(f: Row) => f.sum}
						color={sign > 0 ? 'bg-emerald-500/70' : 'bg-destructive/70'}
					>
						{#snippet name(f: Row)}<Human
								text={reasonText(f.reason, f.bundle)}
								raw={f.reason}
							/>{/snippet}
						{#snippet after(f: Row)}<span class="ml-1 text-xs text-muted-foreground">({f.n}×)</span
							>{/snippet}
					</Bars>
				{/snippet}
				{#snippet sources()}{@render flow(1)}{/snippet}
				{#snippet sinks()}{@render flow(-1)}{/snippet}
				{@render card(
					`Woher kommen ${data.label}?`,
					'Größte Gutschriften der letzten 30 Tage, nach Grund.',
					sources
				)}
				{@render card(
					`Wofür gehen ${data.label} weg?`,
					'Größte Abbuchungen der letzten 30 Tage, nach Grund.',
					sinks
				)}
			</div>
		{/snippet}
	</View>
</Shell>

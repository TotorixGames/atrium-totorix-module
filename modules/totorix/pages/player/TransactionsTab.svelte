<script lang="ts">
	import { reasonText } from '../../shared/explain';
	import Human from '../components/Human.svelte';
	import When from '../components/When.svelte';
	import type { Row } from '../api';
	import { dt, num } from '../../shared/format';
	import LineChart from '../components/LineChart.svelte';
	import Pager from '../components/Pager.svelte';
	import { goto } from '$app/navigation';
	let { player }: { player: Row } = $props();
	type D = { b: string | null; u: string; c: string; hourly: boolean };
	const bucketOf = (data: D) => (data.b ? `&u=${data.u}&b=${data.b}` : '');
	const pick = (data: D) => (p: { t: Date }) =>
		goto(`?c=${data.c}&u=${data.hourly ? 'hour' : 'day'}&b=${p.t.toISOString()}`, {
			noScroll: true
		});
	import View from '../components/View.svelte';
</script>

<View api="/players/{player.id}/transactions">
	{#snippet children(data: Row)}
		{@const bucket = bucketOf(data)}
		<div class="mb-4 flex gap-1">
			{#each data.currencies as cur (cur.k)}
				<a
					href="?c={cur.k}"
					class="rounded-lg px-3 py-1.5 text-sm {data.c === cur.k
						? 'bg-muted text-foreground'
						: 'text-muted-foreground hover:text-foreground'}">{cur.label}</a
				>
			{/each}
		</div>

		<div class="rounded-xl border bg-card mb-6 p-5">
			<div class="mb-3 flex items-baseline justify-between">
				<h2 class="font-semibold">Verlauf {data.label}</h2>
				<span class="text-sm text-muted-foreground"
					>aktuell <span class="font-semibold text-foreground tabular-nums"
						>{num(data.current)}</span
					></span
				>
			</div>
			<LineChart
				points={data.points}
				label={data.label}
				hourly={data.hourly}
				selected={data.b}
				onpick={pick(data)}
			/>
			{#if data.b}
				<div class="mt-3 flex items-center gap-2 text-sm">
					<span class="rounded bg-amber-500/15 px-2 py-0.5 text-amber-600 dark:text-amber-300"
						>{data.u === 'hour' ? 'Stunde' : 'Tag'} ab {dt(data.b)}</span
					>
					<span class="text-muted-foreground"
						>Tabelle und Größte Posten zeigen nur diesen Bucket.</span
					>
					<a class="link ml-auto" href="?c={data.c}" data-sveltekit-noscroll>Filter entfernen</a>
				</div>
			{/if}
		</div>

		<div class="grid gap-6 xl:grid-cols-[2fr_1fr]">
			<div class="rounded-xl border bg-card">
				<form class="flex gap-2 px-4 pt-4">
					<input type="hidden" name="c" value={data.c} />
					{#if data.b}<input type="hidden" name="u" value={data.u} /><input
							type="hidden"
							name="b"
							value={data.b}
						/>{/if}
					<input
						name="q"
						value={data.q ?? ''}
						placeholder="Grund filtern (z. B. BUY, Tebex, rewards)…"
						class="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-ring"
					/>
				</form>
				<div class="overflow-x-auto">
					<table class="data">
						<thead
							><tr
								><th>Zeit</th><th class="text-right">Änderung</th><th class="text-right"
									>Saldo danach</th
								><th>Grund</th><th>Version</th></tr
							></thead
						>
						<tbody>
							{#each data.rows as r (r.v_to)}
								<tr>
									<td class="whitespace-nowrap">
										<When v={r.t_to} player={player.id} />
										{#if r.n > 1 && dt(r.t_from) !== dt(r.t_to)}<div
												class="text-xs text-muted-foreground"
											>
												seit {dt(r.t_from)}
											</div>{/if}
									</td>
									<td
										class="text-right tabular-nums {r.total < 0
											? 'text-destructive'
											: 'text-emerald-600 dark:text-emerald-400'}"
									>
										{r.total > 0 ? '+' : ''}{num(r.total)}
										{#if r.n > 1}<div class="text-xs text-muted-foreground">
												{r.min === r.max ? `je ${num(r.min)}` : `${num(r.min)} … ${num(r.max)}`}
											</div>{/if}
									</td>
									<td class="text-right tabular-nums text-foreground/80">{num(r.after)}</td>
									<td class="text-sm break-words">
										{#if r.n > 1}<span
												class="mr-1 rounded bg-muted px-1.5 py-0.5 font-sans font-semibold text-foreground"
												>{r.n}×</span
											>{/if}
										<Human text={reasonText(r.reason, r.bundle)} raw={r.reason} />
									</td>
									<td class="text-xs whitespace-nowrap text-muted-foreground"
										>{r.n > 1 ? `${r.v_to}–${r.v_from}` : r.v_to}</td
									>
								</tr>
							{:else}
								<tr><td colspan="5" class="text-muted-foreground">Keine Einträge.</td></tr>
							{/each}
						</tbody>
					</table>
				</div>
				<Pager p={data.p} hasMore={data.hasMore} />
			</div>
			<div class="rounded-xl border bg-card self-start">
				<h2 class="px-5 py-4 font-semibold">
					Größte Posten{#if data.b}
						<span class="font-normal text-amber-600 dark:text-amber-300">im Bucket</span>{/if}
				</h2>
				<table class="data">
					<tbody>
						{#each data.top as t (t.reason)}
							<tr>
								<td class="text-sm break-words"
									><a
										class="hover:underline"
										href="?c={data.c}{bucket}&q={encodeURIComponent(t.reason ?? '')}"
										title={t.reason}>{reasonText(t.reason)}</a
									></td
								>
								<td class="text-right text-xs text-muted-foreground">{t.n}×</td>
								<td
									class="text-right tabular-nums {t.sum < 0
										? 'text-destructive'
										: 'text-emerald-600 dark:text-emerald-400'}">{num(t.sum)}</td
								>
							</tr>
						{:else}
							<tr><td class="text-muted-foreground">Keine Einträge.</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{/snippet}
</View>

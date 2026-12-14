<script lang="ts">
	import type { Row } from './api';
	import { num } from '../shared/format';
	import OpeningsTable from './components/OpeningsTable.svelte';
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
</script>

<Shell
	title="Crates"
	description="Welche Crates wie oft geöffnet wurden, was zuletzt herauskam und wie viele Schlüssel noch im Umlauf sind."
>
	<View api="/crates">
		{#snippet children(data: Row)}
			{@const crates = Object.entries(
				Object.groupBy(
					data.byCrate as { crate: string | null; rarity: string; n: number }[],
					(r) => r.crate ?? '?'
				)
			)}
			<div class="mb-6 grid gap-3 md:grid-cols-3">
				{#each crates as [crate, rows] (crate)}
					{@const total = (rows ?? []).reduce((a, r) => a + r.n, 0)}
					<div class="rounded-xl border bg-card p-4">
						<div class="mb-2 flex justify-between">
							<span class="font-semibold">{crate}</span><span
								class="text-sm text-muted-foreground tabular-nums">{num(total)} Openings</span
							>
						</div>
						{#each rows ?? [] as r (r.rarity)}
							<div class="grid grid-cols-[6rem_1fr_4rem] items-center gap-2 text-sm">
								<span class="text-muted-foreground">{r.rarity}</span>
								<span class="h-1.5 rounded-full bg-[#338ced]" style="width:{(r.n / total) * 100}%"
								></span>
								<span class="text-right text-xs tabular-nums"
									>{((r.n / total) * 100).toFixed(1)} %</span
								>
							</div>
						{/each}
					</div>
				{/each}
				<div class="rounded-xl border bg-card p-4">
					<div class="mb-2 font-semibold">Offene Schlüssel</div>
					{#each data.keys as k (k.key)}<div class="flex justify-between text-sm">
							<span class="text-muted-foreground">{k.key.replace('keys_', '')}</span><span
								class="tabular-nums"
								>{num(k.total)}
								<span class="text-xs text-muted-foreground">bei {k.holders} Sp.</span></span
							>
						</div>{/each}
				</div>
			</div>

			<div class="rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">Letzte Openings</h2>
				<OpeningsTable rows={data.recent} showPlayer />
			</div>
		{/snippet}
	</View>
</Shell>

<script lang="ts">
	import type { Row } from './api';
	import { Input } from '$lib/components/ui/input';
	import { SelectField } from '$lib/components/ui/select-field';
	import { page } from '$app/state';
	import { num } from '../shared/format';
	let q = $state(page.url.searchParams.get('q') ?? '');
	let cat = $state<string | null>(null);
	type Item = {
		identity: string;
		category: string | null;
		buy_price: number;
		sell_price: number;
		damage_policy: string;
		notes: string | null;
	};
	const catsOf = (items: Item[]) =>
		[...new Set(items.map((i) => i.category))].filter(Boolean).sort();
	const filter = (items: Item[]) =>
		items.filter(
			(i) =>
				(!cat || i.category === cat) && (!q || i.identity.toLowerCase().includes(q.toLowerCase()))
		);
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
</script>

<Shell
	title="Item-Preise"
	description="Kauf- und Verkaufspreise im Server-Shop sowie die meistverkauften Items der letzten 7 Tage."
>
	<View api="/items">
		{#snippet children(data: Row)}
			{@const cats = catsOf(data.items)}
			{@const rows = filter(data.items)}
			<div class="grid gap-6 xl:grid-cols-[2fr_1fr]">
				<div class="rounded-xl border bg-card">
					<div class="flex gap-2 p-4">
						<Input
							bind:value={q}
							type="search"
							aria-label="Item suchen"
							placeholder="Item suchen…"
							class="flex-1"
						/>
						<SelectField
							bind:value={cat}
							label="Kategorie"
							emptyLabel="Alle Kategorien"
							options={cats.map((c) => ({ value: String(c), label: String(c) }))}
							class="w-56"
						/>
					</div>
					<div class="max-h-[70vh] overflow-auto">
						<table class="data">
							<thead class="sticky top-0 bg-rounded-xl border bg-card"
								><tr
									><th>Item</th><th>Kategorie</th><th class="text-right">Kauf</th><th
										class="text-right">Verkauf</th
									><th>Schaden</th><th>Notiz</th></tr
								></thead
							>
							<tbody>
								{#each rows as i (i.identity)}
									<tr>
										<td class="font-mono text-xs">{i.identity}</td><td
											class="text-xs text-muted-foreground">{i.category}</td
										>
										<td class="text-right tabular-nums">{num(i.buy_price)}</td><td
											class="text-right tabular-nums">{num(i.sell_price)}</td
										>
										<td class="text-xs text-muted-foreground">{i.damage_policy}</td><td
											class="text-xs text-muted-foreground">{i.notes ?? ''}</td
										>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<div class="px-4 py-2 text-xs text-muted-foreground">
						{rows.length} von {data.items.length}
					</div>
				</div>
				<div class="flex flex-col gap-6">
					<div class="rounded-xl border bg-card">
						<h2 class="px-5 py-4 font-semibold">Meistverkauft (7 Tage)</h2>
						<table class="data">
							<tbody>
								{#each data.sold as s (s.identity)}<tr
										><td class="font-mono text-xs">{s.identity}</td><td
											class="text-right tabular-nums">{num(s.sold)}</td
										><td class="text-right text-xs text-muted-foreground">{s.players} Sp.</td></tr
									>{:else}<tr><td class="text-muted-foreground">Keine Verkäufe.</td></tr>{/each}
							</tbody>
						</table>
					</div>
					<div class="rounded-xl border bg-card">
						<h2 class="px-5 py-4 font-semibold">Verzauberungen</h2>
						<div class="max-h-96 overflow-auto">
							<table class="data">
								<thead
									><tr
										><th>Enchant</th><th>Lvl</th><th class="text-right">Kauf</th><th
											class="text-right">Verkauf</th
										></tr
									></thead
								><tbody>
									{#each data.enchants as e (e.enchantment + e.level)}<tr
											><td class="font-mono text-xs">{e.enchantment}</td><td>{e.level}</td><td
												class="text-right tabular-nums">{num(e.buy_value)}</td
											><td class="text-right tabular-nums">{num(e.sell_value)}</td></tr
										>{/each}
								</tbody>
							</table>
						</div>
					</div>
				</div>
			</div>
		{/snippet}
	</View>
</Shell>

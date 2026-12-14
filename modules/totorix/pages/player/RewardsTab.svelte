<script lang="ts">
	import { bundleText, grantStatusText } from '../../shared/explain';
	import Human from '../components/Human.svelte';
	import When from '../components/When.svelte';
	import type { Row } from '../api';
	import { recHref } from '../../shared/format';
	import Pager from '../components/Pager.svelte';
	import DataTable from '../components/DataTable.svelte';
	import OpeningsTable from '../components/OpeningsTable.svelte';
	let { player }: { player: Row } = $props();
	// Payload-Komponenten wie {"data":"5000.0|coins","type":"currency"} lesbar machen.
	const fmt = (payload: { type: string; data: string }[] | null) =>
		(payload ?? [])
			.map((c) =>
				c.type === 'currency' ? c.data.split('|').reverse().join(' ') : `${c.type}: ${c.data}`
			)
			.join(' · ');
	import View from '../components/View.svelte';
</script>

<View api="/players/{player.id}/rewards">
	{#snippet children(data: Row)}
		<div class="grid gap-6 lg:grid-cols-2">
			<div class="rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">
					Crate-Openings <span class="font-normal text-muted-foreground"
						>({data.openings.length}{data.openings.length === 100 ? '+' : ''})</span
					>
				</h2>
				<div class="max-h-96 overflow-y-auto">
					<OpeningsTable rows={data.openings} />
				</div>
			</div>
			<div class="rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">Voucher, Geschenke & Tebex</h2>
				<DataTable
					rows={data.vouchers.map((v: Row) => ({
						Voucher: v.id,
						Gruppe: v.data.group,
						Erstellt: new Date(v.data.created_at),
						Eingelöst: v.data.redeemed_at ? new Date(v.data.redeemed_at) : null
					}))}
				/>
				{#if data.gifts.length}<DataTable
						rows={data.gifts.map((g: Row) => ({
							Geschenk: g.id,
							Von: g.data.gifter,
							An: g.data.receiver,
							Zeit: new Date(g.data.gifted_at)
						}))}
					/>{/if}
				{#if data.orders.length}
					<div class="flex flex-wrap gap-2 px-5 py-3 text-sm">
						<span class="text-muted-foreground">Tebex:</span>
						{#each data.orders as o (o.tx)}<a
								class="link font-mono text-xs"
								href={recHref('doc', 'pantebex:orders', o.tx)}>{o.tx}</a
							>{/each}
					</div>
				{/if}
			</div>
		</div>

		<div class="rounded-xl border bg-card mt-6">
			<h2 class="px-5 py-4 font-semibold">
				Reward-Grants <span class="font-normal text-muted-foreground"
					>({data.counts.total}, davon {data.counts.open} nicht angewendet)</span
				>
			</h2>
			<div class="overflow-x-auto">
				<table class="data">
					<thead
						><tr
							><th>Zeit</th><th>Wofür</th><th>Rev</th><th>Inhalt</th><th>Status</th><th>Grant</th
							></tr
						></thead
					>
					<tbody>
						{#each data.rows as g (g.grant_id)}
							<tr>
								<td><When v={g.claimed_at} player={player.id} /></td>
								<td
									>{#if g.bundle_id}<a class="link" href={recHref('bundle', g.bundle_id)}
											><Human text={bundleText(g.bundle_id)} raw={g.bundle_id} /></a
										>{:else}{g.reason}{/if}</td
								>
								<td>{g.revision}</td>
								<td class="text-xs">{fmt(g.payload)}</td>
								<td
									class={g.status === 'APPLIED'
										? 'text-muted-foreground'
										: 'text-amber-600 dark:text-amber-400'}
									title={g.status}>{grantStatusText(g.status)}</td
								>
								<td class="font-mono text-xs"
									><a class="link" href={recHref('grant', g.grant_id)}>{g.grant_id.slice(0, 8)}…</a
									></td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<Pager p={data.p} hasMore={data.hasMore} />
		</div>
	{/snippet}
</View>

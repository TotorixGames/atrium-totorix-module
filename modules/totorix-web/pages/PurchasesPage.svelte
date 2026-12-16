<script lang="ts">
	import { page } from '$app/state';
	import {
		EmptyState,
		ErrorState,
		LoadingState,
		PageHeader,
		Pagination,
		SearchInput
	} from '$lib/components/layout';
	import { Badge } from '$lib/components/ui/badge';
	import * as Card from '$lib/components/ui/card';
	import { apiFetch } from '$lib/sdk/client';
	import { API, PURCHASE_STATUS_LABELS, type PurchaseRow } from '../schemas';
	import { errorText, formatDateTime, formatMoney } from './helpers';
	import Tabs from './Tabs.svelte';

	const LIMIT = 50;
	const q = $derived(page.url.searchParams.get('q') ?? '');
	const offset = $derived(Number(page.url.searchParams.get('offset') ?? 0) || 0);

	let items = $state<PurchaseRow[]>([]);
	let total = $state(0);
	let loading = $state(true);
	let error = $state('');

	async function load(search: string, from: number) {
		loading = true;
		error = '';
		try {
			const qs = new URLSearchParams({ limit: String(LIMIT), offset: String(from) });
			if (search) qs.set('q', search);
			const data = await apiFetch<{ items: PurchaseRow[]; total: number }>(
				`${API}/purchases?${qs}`
			);
			items = data.items;
			total = data.total;
		} catch (e) {
			error = errorText(e, 'Käufe konnten nicht geladen werden');
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		load(q, offset);
	});
</script>

<div class="space-y-6">
	<PageHeader
		title="Website & Store"
		description="Tebex-Käufe aus dem Store-Webhook. Erstattungen und verlorene Rückbuchungen ziehen die XP wieder ab."
	/>
	<Tabs />
	<div class="max-w-sm">
		<SearchInput param="q" placeholder="Name, UUID oder Transaktion" label="Käufe durchsuchen" />
	</div>

	{#if loading}
		<LoadingState label="Käufe" />
	{:else if error}
		<ErrorState message={error} onretry={() => load(q, offset)} />
	{:else if items.length === 0}
		<EmptyState title={q ? 'Keine Treffer' : 'Noch keine Käufe'} />
	{:else}
		<Card.Root class="overflow-x-auto">
			<table class="w-full text-sm">
				<thead class="border-b text-left text-xs text-muted-foreground">
					<tr>
						<th class="px-4 py-2 font-medium">Bezahlt</th>
						<th class="px-4 py-2 font-medium">Spieler</th>
						<th class="px-4 py-2 font-medium">Pakete</th>
						<th class="px-4 py-2 text-right font-medium">Betrag</th>
						<th class="px-4 py-2 text-right font-medium">XP</th>
						<th class="px-4 py-2 font-medium">Status</th>
						<th class="px-4 py-2 font-medium">Transaktion</th>
					</tr>
				</thead>
				<tbody class="divide-y">
					{#each items as p (p.id)}
						<tr>
							<td class="px-4 py-2 whitespace-nowrap">{formatDateTime(p.paidAt)}</td>
							<td class="px-4 py-2">{p.profile.name}</td>
							<td class="px-4 py-2">
								{p.products
									.map((x) => (x.quantity > 1 ? `${x.quantity}× ${x.name}` : x.name))
									.join(', ')}
							</td>
							<td class="px-4 py-2 text-right tabular-nums">{formatMoney(p.amount, p.currency)}</td>
							<td class="px-4 py-2 text-right tabular-nums">{p.xp}</td>
							<td class="px-4 py-2">
								<Badge variant={p.status === 'complete' ? 'secondary' : 'destructive'}>
									{PURCHASE_STATUS_LABELS[p.status]}
								</Badge>
							</td>
							<td class="px-4 py-2 font-mono text-xs">{p.transactionId}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</Card.Root>
		<Pagination {total} limit={LIMIT} {offset} />
	{/if}
</div>

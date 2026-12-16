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
	import * as Card from '$lib/components/ui/card';
	import { apiFetch } from '$lib/sdk/client';
	import { API, BASE, type ProfileRow } from '../schemas';
	import { errorText, formatDate } from './helpers';
	import Tabs from './Tabs.svelte';

	const LIMIT = 50;
	const q = $derived(page.url.searchParams.get('q') ?? '');
	const offset = $derived(Number(page.url.searchParams.get('offset') ?? 0) || 0);

	let items = $state<ProfileRow[]>([]);
	let total = $state(0);
	let loading = $state(true);
	let error = $state('');

	async function load(search: string, from: number) {
		loading = true;
		error = '';
		try {
			const qs = new URLSearchParams({ limit: String(LIMIT), offset: String(from) });
			if (search) qs.set('q', search);
			const data = await apiFetch<{ items: ProfileRow[]; total: number }>(`${API}/profiles?${qs}`);
			items = data.items;
			total = data.total;
		} catch (e) {
			error = errorText(e, 'Profile konnten nicht geladen werden');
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
		description="Ein Profil je Minecraft-Account, angelegt beim ersten Kauf. XP = Treuepunkte (10 je Euro)."
	/>
	<Tabs />
	<div class="max-w-sm">
		<SearchInput param="q" placeholder="Name oder UUID" label="Profile durchsuchen" />
	</div>

	{#if loading}
		<LoadingState label="Profile" />
	{:else if error}
		<ErrorState message={error} onretry={() => load(q, offset)} />
	{:else if items.length === 0}
		<EmptyState title={q ? 'Keine Treffer' : 'Noch keine Profile'} />
	{:else}
		<Card.Root class="overflow-x-auto">
			<table class="w-full text-sm">
				<thead class="border-b text-left text-xs text-muted-foreground">
					<tr>
						<th class="px-4 py-2 font-medium">Spieler</th>
						<th class="px-4 py-2 font-medium">UUID</th>
						<th class="px-4 py-2 text-right font-medium">XP</th>
						<th class="px-4 py-2 text-right font-medium">Käufe</th>
						<th class="px-4 py-2 font-medium">Seit</th>
					</tr>
				</thead>
				<tbody class="divide-y">
					{#each items as p (p.id)}
						<tr>
							<td class="px-4 py-2">
								<a
									class="hover:underline"
									href={`${BASE}/purchases?q=${encodeURIComponent(p.uuid)}`}>{p.name}</a
								>
							</td>
							<td class="px-4 py-2 font-mono text-xs">{p.uuid}</td>
							<td class="px-4 py-2 text-right tabular-nums">{p.xp}</td>
							<td class="px-4 py-2 text-right tabular-nums">{p.purchases}</td>
							<td class="px-4 py-2 whitespace-nowrap">{formatDate(p.createdAt)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</Card.Root>
		<Pagination {total} limit={LIMIT} {offset} />
	{/if}
</div>

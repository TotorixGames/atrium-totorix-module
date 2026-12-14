<script lang="ts">
	import type { Row } from '../api';
	import { recHref, BASE, API } from '../../shared/format';
	import Val from '../components/Val.svelte';
	import Pager from '../components/Pager.svelte';
	let { player }: { player: Row } = $props();
	// UUIDv7: die ersten 48 Bit sind Millis.
	const time = (id: string) => new Date(parseInt(id.replaceAll('-', '').slice(0, 12), 16));
	const summary = (a: string, w: Record<string, unknown> | null) =>
		w ? String(w.line ?? w.text ?? w.description ?? JSON.stringify(w)) : '';
	import View from '../components/View.svelte';
</script>

<View api="/players/{player.id}/audit">
	{#snippet children(data: Row)}
		<div class="mb-4 flex flex-wrap gap-2 text-sm">
			<a
				href="?"
				class="rounded-md border px-2 py-1 {data.action
					? 'border-border text-muted-foreground'
					: 'border-foreground/40'}">Alle</a
			>
			{#each data.actions as a (a.action)}
				<a
					href="?a={a.action}"
					class="rounded-md border px-2 py-1 {data.action === a.action
						? 'border-foreground/40'
						: 'border-border text-muted-foreground'}"
					>{a.action} <span class="text-muted-foreground">{a.n}</span></a
				>
			{/each}
		</div>

		<div class="rounded-xl border bg-card">
			<div class="overflow-x-auto">
				<table class="data">
					<thead
						><tr><th>Zeit</th><th>Aktion</th><th>Server</th><th>Details</th><th>Ort</th></tr></thead
					>
					<tbody>
						{#each data.rows as r (r.id)}
							<tr>
								<td class="whitespace-nowrap"
									><a class="link" href={recHref('audit', r.id)}><Val v={time(r.id)} /></a></td
								>
								<td class="text-xs">{r.action}</td>
								<td class="text-xs text-muted-foreground">{r.server}</td>
								<td class="font-mono text-xs break-all"
									>{#if r.action === 'pantheon:chat'}<a
											href="{BASE}/chat?at={r.id}"
											class="decoration-dotted hover:underline"
											data-preview="{API}/preview?chat={r.id}">{summary(r.action, r.with_data)}</a
										>{:else}{summary(r.action, r.with_data)}{/if}</td
								>
								<td class="text-xs whitespace-nowrap text-muted-foreground"
									>{r.world ?? ''}
									{r.x != null
										? `${Math.round(r.x)} ${Math.round(r.y)} ${Math.round(r.z)}`
										: ''}</td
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

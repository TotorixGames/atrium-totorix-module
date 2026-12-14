<script lang="ts">
	import { endReasonText } from '../../shared/explain';
	import Human from '../components/Human.svelte';
	import When from '../components/When.svelte';
	import type { Row } from '../api';
	import { duration, recHref } from '../../shared/format';
	import Pager from '../components/Pager.svelte';
	let { player }: { player: Row } = $props();
	import View from '../components/View.svelte';
</script>

<View api="/players/{player.id}/sessions">
	{#snippet children(data: Row)}
		{@const max = Math.max(1, ...data.servers.map((s: { ms: number }) => s.ms))}
		<div class="rounded-xl border bg-card mb-6 p-5">
			<h2 class="mb-3 font-semibold">Spielzeit pro Server</h2>
			{#each data.servers as s (s.server_name)}
				<div class="mb-1.5 grid grid-cols-[10rem_1fr_5rem] items-center gap-3 text-sm">
					<span class="truncate text-muted-foreground">{s.server_name}</span>
					<span class="h-2 rounded-full bg-[#338ced]" style="width:{(s.ms / max) * 100}%"></span>
					<span class="text-right tabular-nums">{duration(s.ms)}</span>
				</div>
			{/each}
		</div>

		<div class="rounded-xl border bg-card">
			<div class="overflow-x-auto">
				<table class="data">
					<thead
						><tr
							><th>#</th><th>Start</th><th>Dauer</th><th>AFK</th><th>Server</th><th>Host</th><th
								>IP</th
							><th>Version</th><th>Ende</th></tr
						></thead
					>
					<tbody>
						{#each data.rows as s (s.session_id)}
							<tr>
								<td><a class="link" href={recHref('session', s.session_id)}>{s.session_id}</a></td>
								<td><When v={s.session_start} player={player.id} /></td>
								<td>{s.session_end ? duration(+s.session_end - +s.session_start) : 'aktiv'}</td>
								<td>{duration(s.afk_duration_millis)}</td>
								<td class="text-xs text-muted-foreground">{s.servers ?? '–'}</td>
								<td>{s.hostname ?? '–'}</td>
								<td class="font-mono text-xs"
									><a
										class="link"
										href={recHref(
											'rows',
											'plugin',
											'player_srv_player_sessions',
											'ip_address',
											s.ip_address
										)}>{s.ip_address}</a
									></td
								>
								<td>{s.protocol_version}</td>
								<td class="text-xs text-muted-foreground"
									><Human text={endReasonText(s.end_reason)} raw={s.end_reason} /></td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<Pager p={data.p} hasMore={data.hasMore} total={data.total} />
		</div>
	{/snippet}
</View>

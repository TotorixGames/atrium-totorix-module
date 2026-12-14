<script lang="ts">
	import When from '../components/When.svelte';
	import type { Row } from '../api';
	import { num, headUrl, playerHref, recHref, API } from '../../shared/format';
	import View from '../components/View.svelte';

	let { player }: { player: Row } = $props();
	const ipRows = (ip: string) =>
		recHref('rows', 'plugin', 'player_srv_player_sessions', 'ip_address', ip);
</script>

<View api="/players/{player.id}/connections" query={false}>
	{#snippet children(data: Row)}
		<div class="grid gap-6 xl:grid-cols-2">
			<div class="rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">
					Accounts mit gleicher IP <span class="font-normal text-muted-foreground"
						>({data.alts?.length ?? '–'})</span
					>
				</h2>
				<p class="-mt-2 px-5 pb-3 text-xs text-muted-foreground">
					Mögliche Zweitaccounts – oder Geschwister, Schule, öffentliches WLAN. Viele geteilte IPs
					sprechen eher für dieselbe Person.
				</p>
				<div class="overflow-x-auto">
					<table class="data">
						<thead
							><tr
								><th>Spieler</th><th class="text-right">Geteilte IPs</th><th>Zuletzt</th><th
									>Status</th
								></tr
							></thead
						>
						<tbody>
							{#each data.alts ?? [] as a (a.player_id)}
								<tr>
									<td>
										<a
											href={playerHref(a.player_id)}
											data-preview="{API}/preview?q={a.player_id}"
											class="flex items-center gap-2"
										>
											<img
												src={headUrl(a.player_id, 3)}
												alt=""
												class="size-6 rounded bg-muted"
												loading="lazy"
											/>{a.name ?? a.player_id}
										</a>
									</td>
									<td class="text-right tabular-nums">{a.shared_ips}</td>
									<td class="text-xs"><When v={a.last} player={a.player_id} /></td>
									<td class="text-xs"
										>{#if a.punished}<span class="text-destructive">aktive Strafe</span>{/if}</td
									>
								</tr>
							{:else}
								<tr
									><td colspan="4" class="text-muted-foreground"
										>{data.alts ? 'Keine.' : 'Nicht verfügbar.'}</td
									></tr
								>
							{/each}
						</tbody>
					</table>
				</div>
			</div>

			<div class="rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">
					IP-Adressen <span class="font-normal text-muted-foreground">({data.ips.length})</span>
				</h2>
				<div class="max-h-[32rem] overflow-auto">
					<table class="data">
						<thead
							><tr
								><th>IP</th><th class="text-right">Sessions</th><th class="text-right">Accounts</th
								><th>Erstmals</th><th>Zuletzt</th></tr
							></thead
						>
						<tbody>
							{#each data.ips as ip (ip.ip_address)}
								<tr>
									<td class="font-mono text-xs"
										><a class="link" href={ipRows(ip.ip_address)}>{ip.ip_address}</a></td
									>
									<td class="text-right tabular-nums">{num(ip.sessions)}</td>
									<td
										class="text-right tabular-nums {ip.accounts > 1
											? 'font-semibold text-amber-600 dark:text-amber-400'
											: ''}">{ip.accounts}</td
									>
									<td class="text-xs"><When v={ip.first} player={player.id} /></td>
									<td class="text-xs"><When v={ip.last} player={player.id} /></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>

			<div class="rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">Verbunden über</h2>
				<table class="data">
					<thead
						><tr><th>Hostname</th><th class="text-right">Sessions</th><th>Zuletzt</th></tr></thead
					>
					<tbody>
						{#each data.hosts as h (h.hostname)}
							<tr
								><td class="font-mono text-xs">{h.hostname}</td><td class="text-right tabular-nums"
									>{num(h.sessions)}</td
								><td class="text-xs"><When v={h.last} player={player.id} /></td></tr
							>
						{/each}
					</tbody>
				</table>
			</div>

			<div class="flex flex-col gap-6">
				<div class="rounded-xl border bg-card">
					<h2 class="px-5 py-4 font-semibold">Client-Versionen (Protokoll)</h2>
					<table class="data">
						<thead
							><tr><th>Protokoll</th><th class="text-right">Sessions</th><th>Zuletzt</th></tr
							></thead
						>
						<tbody>
							{#each data.versions as v (v.protocol_version)}
								<tr
									><td>{v.protocol_version ?? '–'}</td><td class="text-right tabular-nums"
										>{num(v.sessions)}</td
									><td class="text-xs"><When v={v.last} player={player.id} /></td></tr
								>
							{/each}
						</tbody>
					</table>
				</div>
				<div class="rounded-xl border bg-card">
					<h2 class="px-5 py-4 font-semibold">Gesperrte Adressen (Bans)</h2>
					{#if data.banned?.length}
						<table class="data">
							<tbody>
								{#each data.banned as b (b.address)}<tr
										><td class="font-mono text-xs">{b.address}</td><td class="text-xs"
											><When v={b.updated} player={player.id} /></td
										></tr
									>{/each}
							</tbody>
						</table>
					{:else}
						<p class="px-5 pb-4 text-sm text-muted-foreground">
							{data.banned ? 'Keine.' : 'Nicht verfügbar.'}
						</p>
					{/if}
				</div>
			</div>
		</div>
	{/snippet}
</View>

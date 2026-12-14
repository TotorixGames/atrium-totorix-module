<script lang="ts">
	import { dev } from '../devmode.svelte';
	import { lpText, saveCauseText } from '../../shared/explain';
	import Human from '../components/Human.svelte';
	import When from '../components/When.svelte';
	import type { Row } from '../api';
	import { BASE, dt, playerHref, recHref } from '../../shared/format';
	import DataTable from '../components/DataTable.svelte';
	import View from '../components/View.svelte';

	let { player }: { player: Row } = $props();
	const PTYPE = ['Ban', 'Mute', 'Warn', 'Kick'];
	// LuckPerms speichert Sekunden
	const lpTime = (t: number) => new Date(t * 1000);
</script>

{#snippet card(title: string, n: number | null, hint?: string)}
	<h2 class="px-5 pt-4 font-semibold">
		{title}
		{#if n !== null}<span class="font-normal text-muted-foreground">({n})</span>{/if}
	</h2>
	<p class="px-5 pb-3 text-xs text-muted-foreground">{hint ?? ''}</p>
{/snippet}

{#snippet na()}<p class="px-5 pb-4 text-sm text-muted-foreground">Nicht verfügbar.</p>{/snippet}

<View api="/players/{player.id}/moderation" query={false}>
	{#snippet children(data: Row)}
		{@const active = data.received.filter((r: Row) => r.aktiv)}
		<div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
			{#each [['Aktive Strafen', active.length], ...PTYPE.map( (t, i) => [t + 's', data.received.filter((r: Row) => r.type === i).length] )] as [label, v] (label)}
				<div
					class="rounded-xl border bg-card px-4 py-3 {label === 'Aktive Strafen' && v
						? 'border-destructive/60'
						: ''}"
				>
					<div class="text-xs text-muted-foreground">{label}</div>
					<div
						class="font-semibold tabular-nums {label === 'Aktive Strafen' && v
							? 'text-destructive'
							: ''}"
					>
						{v}
					</div>
				</div>
			{/each}
		</div>

		<div class="flex flex-col gap-6">
			<div class="rounded-xl border bg-card">
				{@render card('Erhaltene Strafen', data.received.length)}
				{#if data.received.length}
					<div class="overflow-x-auto">
						<table class="data">
							<thead
								><tr
									><th>#</th><th>Typ</th><th>Grund</th><th>Von</th><th>Bereich</th><th>Start</th><th
										>Ende</th
									><th>Status</th></tr
								></thead
							>
							<tbody>
								{#each data.received as r (r.id)}
									<tr>
										<td><a class="link" href={recHref('punishment', r.id)}>{r.id}</a></td>
										<td>{PTYPE[r.type] ?? r.type}</td>
										<td>{r.reason}</td>
										<td
											>{#if r.operator}<a class="link" href={playerHref(r.operator)}
													>{r.operator_name ?? r.operator}</a
												>{:else}<span class="text-muted-foreground">Konsole</span>{/if}</td
										>
										<td class="text-xs text-muted-foreground">{r.scope ?? ''}</td>
										<td><When v={r.start_time} player={player.id} /></td>
										<td class="whitespace-nowrap">{r.end_time ? dt(r.end_time) : 'permanent'}</td>
										<td class="text-xs"
											>{#if r.revoked_at}<span class="text-muted-foreground"
													>aufgehoben {dt(r.revoked_at)}</span
												>{:else if r.aktiv}<span class="text-destructive">aktiv</span>{/if}</td
										>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{:else}
					<p class="px-5 pb-4 text-sm text-muted-foreground">Keine Strafen.</p>
				{/if}
			</div>

			{#if data.issued.length}
				<div class="rounded-xl border bg-card">
					{@render card('Vergebene Strafen (als Teammitglied)', data.issued.length)}
					<div class="max-h-96 overflow-auto">
						<table class="data">
							<thead
								><tr
									><th>#</th><th>Typ</th><th>Spieler</th><th>Grund</th><th>Start</th><th>Ende</th
									></tr
								></thead
							>
							<tbody>
								{#each data.issued as r (r.id)}
									<tr>
										<td><a class="link" href={recHref('punishment', r.id)}>{r.id}</a></td>
										<td>{PTYPE[r.type] ?? r.type}</td>
										<td
											>{#if r.victim_uuid}<a
													class="link"
													href={playerHref(r.victim_uuid, 'moderation')}
													>{r.victim_name ?? r.victim_uuid}</a
												>{:else}IP{/if}</td
										>
										<td>{r.reason}</td>
										<td><When v={r.start_time} player={player.id} /></td>
										<td class="whitespace-nowrap"
											>{r.revoked_at ? 'aufgehoben' : r.end_time ? dt(r.end_time) : 'permanent'}</td
										>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{/if}

			<div class="grid gap-6 lg:grid-cols-2">
				<div class="rounded-xl border bg-card">
					{@render card(
						'Rang- & Rechte-Änderungen',
						data.lpActed?.length ?? null,
						'LuckPerms-Log: was andere (oder Voucher/Tebex) an diesem Spieler geändert haben.'
					)}
					{#if data.lpActed}
						<div class="max-h-96 overflow-auto">
							<DataTable
								rows={data.lpActed.map((a: Row) => ({
									Zeit: lpTime(a.time),
									Von: a.actor_name,
									Aktion: lpText(a.action),
									...(dev.on ? { Roh: a.action } : {})
								}))}
							/>
						</div>
					{:else}{@render na()}{/if}
				</div>
				<div class="rounded-xl border bg-card">
					{@render card(
						'Rechte & Gruppen',
						data.permissions?.length ?? null,
						'Direkt vergebene LuckPerms-Einträge; ⏱ = zeitlich begrenzt.'
					)}
					{#if data.permissions}
						<div class="max-h-96 overflow-auto">
							<DataTable
								rows={data.permissions.map((p: Row) => ({
									Recht: p.permission,
									Wert: p.value,
									Kontext:
										[p.server, p.world].filter((x: string) => x && x !== 'global').join(' / ') ||
										'–',
									Ablauf: p.expiry ? lpTime(p.expiry) : 'permanent'
								}))}
							/>
						</div>
					{:else}{@render na()}{/if}
				</div>
			</div>

			{#if data.lpActor?.length}
				<div class="rounded-xl border bg-card">
					{@render card('LuckPerms-Aktionen dieses Spielers', data.lpActor.length)}
					<div class="max-h-96 overflow-auto">
						<table class="data">
							<thead><tr><th>Zeit</th><th>Ziel</th><th>Aktion</th></tr></thead>
							<tbody>
								{#each data.lpActor as a, i (i)}
									<tr>
										<td><When v={lpTime(a.time)} player={player.id} /></td>
										<td
											>{#if a.type === 'U' && /^[0-9a-f-]{36}$/.test(a.acted_uuid)}<a
													class="link"
													href={playerHref(a.acted_uuid)}>{a.acted_name}</a
												>{:else}{a.acted_name}
												<span class="text-xs text-muted-foreground"
													>({a.type === 'G' ? 'Gruppe' : a.type})</span
												>{/if}</td
										>
										<td><Human text={lpText(a.action)} raw={a.action} /></td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{/if}

			<div class="grid gap-6 lg:grid-cols-2">
				<div class="rounded-xl border bg-card">
					{@render card(
						'Chat-Nachrichten',
						data.chat?.length ?? null,
						'Die letzten 200; Klick springt in den Chat-Verlauf.'
					)}
					{#if data.chat}
						{#if data.chat.length}
							<div class="max-h-[32rem] overflow-auto px-5 pb-4 font-mono text-xs">
								{#each data.chat as c (c.id)}
									<a
										href="{BASE}/chat?at={c.id}"
										class="flex gap-3 rounded px-1 py-0.5 hover:bg-muted"
									>
										<span class="shrink-0 text-muted-foreground">{dt(c.at)}</span>
										<span class="shrink-0 text-muted-foreground"
											>{c.server?.replace('prod_', '')}</span
										>
										<span class="break-all">{c.text}</span>
									</a>
								{/each}
							</div>
						{:else}<p class="px-5 pb-4 text-sm text-muted-foreground">Keine Nachrichten.</p>{/if}
					{:else}{@render na()}{/if}
				</div>
				<div class="rounded-xl border bg-card">
					{@render card(
						'Inventar-Snapshots (HuskSync)',
						data.snapshots?.length ?? null,
						'Wann der Spielstand gesichert wurde; der Inhalt selbst ist binär gespeichert.'
					)}
					{#if data.snapshots}
						<div class="max-h-[32rem] overflow-auto">
							<DataTable
								rows={data.snapshots.map((s: Row) => ({
									Zeit: s.timestamp,
									Anlass: saveCauseText(s.save_cause),
									Angepinnt: s.pinned,
									Größe: `${Math.round(s.bytes / 1024)} KB`
								}))}
							/>
						</div>
					{:else}{@render na()}{/if}
				</div>
			</div>
		</div>
	{/snippet}
</View>

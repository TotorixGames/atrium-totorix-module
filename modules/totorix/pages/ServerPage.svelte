<script lang="ts">
	import { lpText } from '../shared/explain';
	import Human from './components/Human.svelte';
	import When from './components/When.svelte';
	import type { Row } from './api';
	import { num, playerHref } from '../shared/format';
	import DataTable from './components/DataTable.svelte';
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
</script>

{#snippet block(title: string, rows: Record<string, unknown>[] | null, hint = '')}
	<div class="rounded-xl border bg-card">
		<h2 class="px-5 pt-4 font-semibold">
			{title}
			{#if rows}<span class="font-normal text-muted-foreground">({rows.length})</span>{/if}
		</h2>
		<p class="px-5 pb-3 text-xs text-muted-foreground">{hint}</p>
		{#if rows}<div class="max-h-[28rem] overflow-auto"><DataTable {rows} /></div>
		{:else}<p class="px-5 pb-4 text-sm text-muted-foreground">Nicht verfügbar.</p>{/if}
	</div>
{/snippet}

<Shell
	title="Server"
	description="Ränge, Warps, Events, Wirtschaft und das LuckPerms-Log des ganzen Netzwerks."
>
	<View api="/server" query={false}>
		{#snippet children(data: Row)}
			<div class="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
				{#each [['Coins im Umlauf', num(Math.round(data.money.coins ?? 0))], ['Gems im Umlauf', num(data.money.gems)], ['Reputation gesamt', num(data.money.rep)], ['Skillpunkte gesamt', num(data.money.sp)], ['Steuerkasse', data.tax?.[0] ? num(Math.round(Number(data.tax[0].balance))) : '–']] as [label, v] (label)}
					<div class="rounded-xl border bg-card px-4 py-3">
						<div class="text-xs text-muted-foreground">{label}</div>
						<div class="text-xl font-semibold tabular-nums">{v}</div>
					</div>
				{/each}
			</div>
			<div class="grid gap-6 lg:grid-cols-2">
				{@render block(
					'Ränge',
					data.groups?.map((g: Row) => ({
						Gruppe: g.name,
						'Als Hauptrang': g.primary,
						Mitglieder: g.members,
						Rechte: g.permissions
					})) ?? null,
					'Mitglieder = Spieler mit group.<name>; Hauptrang laut LuckPerms.'
				)}
				{@render block('Warps', data.warps)}
				{@render block(
					'Events',
					data.events?.map((e: Row) => ({
						Event: e.title ?? e.module_key,
						Aktiv: e.enabled,
						Start: e.start_at,
						Ende: e.end_at,
						Abgeschlossen: e.finalized_at
					})) ?? null
				)}
				{@render block(
					'Steuerkasse',
					data.tax?.map((t: Row) => ({
						Stand: num(Math.round(Number(t.balance))),
						Buchungen: num(t.buchungen),
						'Letzte 7 Tage': num(Math.round(t.woche ?? 0)),
						Aktualisiert: t.updated_at
					})) ?? null
				)}
			</div>
			<div class="mt-6 rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">
					LuckPerms-Log <span class="font-normal text-muted-foreground">(letzte 200)</span>
				</h2>
				{#if data.log}
					<div class="max-h-[40rem] overflow-auto">
						<table class="data">
							<thead><tr><th>Zeit</th><th>Von</th><th>Ziel</th><th>Aktion</th></tr></thead>
							<tbody>
								{#each data.log as a (a.id)}
									<tr>
										<td><When v={a.time * 1000} /></td>
										<td
											>{#if /^[0-9a-f-]{36}$/.test(a.actor_uuid) && !a.actor_uuid.startsWith('00000000')}<a
													class="link"
													href={playerHref(a.actor_uuid)}>{a.actor_name}</a
												>{:else}<span class="text-muted-foreground">{a.actor_name}</span>{/if}</td
										>
										<td
											>{#if a.type === 'U'}<a
													class="link"
													href={playerHref(a.acted_uuid, 'moderation')}>{a.acted_name}</a
												>{:else}{a.acted_name}
												<span class="text-xs text-muted-foreground"
													>({a.type === 'G' ? 'Gruppe' : 'Track'})</span
												>{/if}</td
										>
										<td><Human text={lpText(a.action)} raw={a.action} /></td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{:else}<p class="px-5 pb-4 text-sm text-muted-foreground">Nicht verfügbar.</p>{/if}
			</div>
		{/snippet}
	</View>
</Shell>

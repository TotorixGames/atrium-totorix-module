<script lang="ts">
	import type { Row } from './api';
	import type { Component } from 'svelte';
	import type { ModulePageProps } from '$lib/sdk/types/module-ui';
	import { LinkTabs } from '$lib/components/layout';
	import { headUrl, duration, ago, dt, num, playerHref } from '../shared/format';
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
	import OverviewTab from './player/OverviewTab.svelte';
	import ConnectionsTab from './player/ConnectionsTab.svelte';
	import ProgressTab from './player/ProgressTab.svelte';
	import SessionsTab from './player/SessionsTab.svelte';
	import TransactionsTab from './player/TransactionsTab.svelte';
	import RewardsTab from './player/RewardsTab.svelte';
	import RecordsTab from './player/RecordsTab.svelte';
	import AuditTab from './player/AuditTab.svelte';
	import ModerationTab from './player/ModerationTab.svelte';

	let { params }: ModulePageProps = $props();

	// [Pfad, Name, Inhalt, Erklärung in einem Satz]
	const TABS: [string, string, Component<{ player: Row }>, string][] = [
		[
			'',
			'Übersicht',
			OverviewTab,
			'Das Wichtigste auf einen Blick: wie viel und wann der Spieler spielt, letzte Logins, Strafen, Käufe.'
		],
		[
			'moderation',
			'Moderation',
			ModerationTab,
			'Für Team-Entscheidungen: Strafen, Rang-Änderungen, Rechte, eigene Chat-Nachrichten und Inventar-Sicherungen.'
		],
		[
			'connections',
			'Verbindungen',
			ConnectionsTab,
			'Von wo sich der Spieler verbindet. „Accounts mit gleicher IP“ hilft beim Erkennen von Zweitaccounts (Vorsicht: Geschwister/WLAN).'
		],
		[
			'progress',
			'Fortschritt',
			ProgressTab,
			'Spielfortschritt: Level, Skills, Achievements, Daily-Logins, Homes, Shops.'
		],
		[
			'sessions',
			'Sessions',
			SessionsTab,
			'Jeder einzelne Login mit Dauer, Server und Grund des Verlassens.'
		],
		[
			'transactions',
			'Transaktionen',
			TransactionsTab,
			'Jede Änderung an Coins, Gems, Reputation und Skillpunkten – woher Geld kam und wohin es ging.'
		],
		[
			'rewards',
			'Belohnungen',
			RewardsTab,
			'Was der Spieler bekommen hat: Crate-Inhalte, Gutscheine, Tebex-Käufe, Daily- und Achievement-Belohnungen.'
		],
		[
			'records',
			'Rohdaten',
			RecordsTab,
			'Für Entwickler: gespeicherte Pantheon-Datensätze des Spielers, unverändert.'
		],
		[
			'audit',
			'Aktionen (technisch)',
			AuditTab,
			'Für Entwickler: jede protokollierte Aktion (Chat, Befehle, Joins …) mit Position. Lesbarer ist das Log.'
		]
	];
	const current = $derived(TABS.find(([k]) => k === (params.tab ?? '')) ?? TABS[0]!);
	const Tab = $derived(current[2]);
	const BAL = [
		['coins', 'Coins'],
		['gems', 'Gems'],
		['rep', 'Reputation'],
		['sp', 'Skillpunkte']
	] as const;
</script>

<Shell title="Spieler">
	<View api="/players/{params.id}" query={false}>
		{#snippet children(data: Row)}
			<div class="mb-6 rounded-xl border bg-card">
				<div class="flex flex-wrap items-center gap-4 p-5">
					<img src={headUrl(data.id, 8)} alt="" class="size-14 rounded-md bg-muted" />
					<div class="min-w-0 flex-1">
						<h2 class="flex flex-wrap items-center gap-2 text-2xl font-semibold">
							{data.name}
							<span
								class="size-2.5 rounded-full {data.online
									? 'bg-emerald-500'
									: 'bg-muted-foreground/40'}"
								title={data.online ? 'online' : 'offline'}
							></span>
							{#each data.groups.length ? data.groups : data.group ? [{ name: data.group, weight: 0, expiry: 0 }] : [] as g, i (g.name)}
								<span
									class="rounded-md border px-2 py-0.5 text-xs font-normal {i === 0
										? 'border-foreground/40'
										: 'text-muted-foreground'}"
									title={g.expiry ? `bis ${dt(g.expiry * 1000)}` : 'permanent'}
									>{g.name}{g.expiry ? ' ⏱' : ''}</span
								>
							{/each}
							{#if data.activePunishments}<a
									href={playerHref(data.id)}
									class="rounded-md border border-destructive/50 bg-destructive/10 px-2 py-0.5 text-xs font-normal text-destructive"
									>⚠ {data.activePunishments} aktive Strafe{data.activePunishments > 1
										? 'n'
										: ''}</a
								>{/if}
						</h2>
						<div class="font-mono text-xs text-muted-foreground select-all">{data.id}</div>
					</div>
				</div>
				<div class="grid grid-cols-2 border-t md:grid-cols-4 xl:grid-cols-8">
					<div class="px-5 py-3">
						<div class="text-xs text-muted-foreground">Status</div>
						<div class="font-semibold">{data.online ? 'Online' : 'Offline'}</div>
						<div class="truncate text-xs text-muted-foreground">
							{data.online ? `seit ${dt(data.last?.session_start)}` : (data.last?.hostname ?? '')}
						</div>
					</div>
					<div class="px-5 py-3">
						<div class="text-xs text-muted-foreground">Spielzeit</div>
						<div class="font-semibold">{duration(data.offline?.playtime_millis)}</div>
						<div class="text-xs text-muted-foreground">
							davon AFK {duration(data.offline?.afk_duration_millis)}
						</div>
					</div>
					<div class="px-5 py-3" title={dt(data.offline?.first_seen)}>
						<div class="text-xs text-muted-foreground">Erster Join</div>
						<div class="font-semibold">{ago(data.offline?.first_seen)}</div>
						<div class="text-xs text-muted-foreground">{dt(data.offline?.first_seen)}</div>
					</div>
					<div class="px-5 py-3" title={dt(data.offline?.last_seen)}>
						<div class="text-xs text-muted-foreground">Zuletzt gesehen</div>
						<div class="font-semibold">{data.online ? 'Jetzt' : ago(data.offline?.last_seen)}</div>
						<div class="text-xs text-muted-foreground">{dt(data.offline?.last_seen)}</div>
					</div>
					{#each BAL as [k, label] (k)}
						<a
							href="{playerHref(data.id, 'transactions')}?c={k}"
							class="px-5 py-3 hover:bg-muted/60"
						>
							<div class="text-xs text-muted-foreground">{label}</div>
							<div class="font-semibold tabular-nums">{num(data.balances[k])}</div>
						</a>
					{/each}
				</div>
			</div>

			<div class="mb-2">
				<LinkTabs
					label="Spielerbereiche"
					tabs={TABS.map(([k, label]) => ({ label, href: playerHref(data.id, k) }))}
				/>
			</div>
			<p class="mb-5 text-sm text-muted-foreground">{current[3]}</p>
			<Tab player={data} />
		{/snippet}
	</View>
</Shell>

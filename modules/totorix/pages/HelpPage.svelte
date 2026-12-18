<script lang="ts">
	import { BASE } from '../shared/format';
	import Shell from './components/Shell.svelte';

	// Typische Aufgaben im Support – Schritt für Schritt.
	const TASKS: [string, string[]][] = [
		[
			'Ein Spieler wurde gemeldet (Beleidigung, Spam …)',
			[
				'Namen oben ins Suchfeld eingeben und den Spieler öffnen.',
				'Reiter „Moderation“: Gab es schon Strafen? Was hat er zuletzt geschrieben?',
				'Auf die Uhrzeit der Nachricht klicken → das Log zeigt, was davor und danach passiert ist (auch private Nachrichten).',
				'Im Log „filtern“ neben einem Namen klicken, um nur einen Spieler zu sehen.'
			]
		],
		[
			'Verdacht auf Zweitaccount / Ban-Umgehung',
			[
				'Spieler öffnen → Reiter „Verbindungen“.',
				'„Accounts mit gleicher IP“: rot markiert = dieser andere Account ist gerade gesperrt.',
				'Achtung: Geschwister, Schule oder öffentliches WLAN teilen sich auch eine IP. Viele gemeinsame IPs sprechen eher für dieselbe Person.'
			]
		],
		[
			'„Mir fehlen Coins / Items!“',
			[
				'Spieler öffnen → „Transaktionen“: jede Coin-Änderung mit Grund (Shop-Kauf, Überweisung, Plot …).',
				'Für Items: „Moderation“ → „Inventar-Sicherungen“ zeigt, wann der Spielstand gespeichert wurde (Wiederherstellen macht ein Admin im Spiel).',
				'Datum anklicken → im Log sieht man, was der Spieler zu der Zeit getan hat (Befehle, Käufe, Logout).'
			]
		],
		[
			'„Ich habe einen Rang gekauft, aber nicht bekommen“',
			[
				'Spieler öffnen → „Belohnungen“: Tebex-Käufe und Gutscheine (eingelöst oder nicht).',
				'„Moderation“ → „Rang- & Rechte-Änderungen“: wurde der Rang vergeben, und von wem (Tebex, Gutschein, Team)?',
				'Status „wartet“ bei Belohnungen heißt meist: der Spieler war noch nicht online, sie wird beim nächsten Login ausgezahlt.'
			]
		],
		[
			'Was war zu einer bestimmten Uhrzeit los?',
			[
				'Bereich „Log“ öffnen und oben Datum/Uhrzeit wählen.',
				'Mit den farbigen Schaltern Arten ein-/ausblenden; „nur“ zeigt ausschließlich diese Art.'
			]
		]
	];

	const TERMS: [string, string][] = [
		[
			'UUID',
			'Feste ID eines Minecraft-Accounts. Der Name kann sich ändern, die UUID nie – deshalb suchen wir damit.'
		],
		[
			'Session',
			'Ein Besuch: vom Login bis zum Verlassen. „Proxy/Server abgestürzt“ heißt, die Verbindung brach ohne normales Verlassen ab.'
		],
		['AFK', 'Zeit, in der der Spieler online war, sich aber nicht bewegt hat.'],
		[
			'Ban / Mute / Warn / Kick',
			'Ban = Server gesperrt, Mute = darf nicht schreiben, Warn = Verwarnung, Kick = einmal rausgeworfen. „permanent“ = ohne Ablaufdatum.'
		],
		[
			'Rang / Gruppe',
			'LuckPerms-Gruppe wie vip, mvp, supporter. Ein Spieler kann mehrere haben; ⏱ = nur auf Zeit.'
		],
		[
			'Recht (Permission)',
			'Einzelne Erlaubnis, z. B. „abilities.flight“. Ränge bündeln viele Rechte.'
		],
		[
			'Gutschein (Voucher)',
			'Rang zum Einlösen, z. B. aus einem Tebex-Kauf oder als Geschenk. „Eingelöst“ = Rang wurde aktiviert.'
		],
		[
			'Belohnung (Grant)',
			'Etwas, das der Server einem Spieler gutschreibt (Crate-Inhalt, Daily, Achievement). „ausgezahlt“ = angekommen.'
		],
		['Tebex', 'Der Online-Shop für Echtgeld-Käufe. Eine Bestellung hat eine Nummer wie tbx-…'],
		['Crate', 'Kiste, die mit einem Schlüssel geöffnet wird und zufällige Belohnungen gibt.'],
		[
			'Daily / Streak',
			'Tägliche Belohnung. Streak = Tage in Folge; ein Saver rettet die Serie bei einem verpassten Tag.'
		],
		[
			'Inventar-Sicherung (HuskSync)',
			'Gespeicherter Spielstand (Inventar, Endertruhe …), z. B. beim Verlassen. Damit kann ein Admin Items zurückholen.'
		],
		[
			'Pantheon / Audit',
			'Technische Protokolle im Hintergrund. Für den Alltag reicht das Log; die Reiter „Rohdaten“ und „Aktionen (technisch)“ sind für Entwickler.'
		]
	];

	const SOURCES: [string, string][] = [
		[
			'Spieler-Kopf, Sessions, Verbindungen',
			'player_srv_offline_players, player_srv_player_sessions, player_srv_hostnames, player_srv_session_server_playtime'
		],
		[
			'Strafen',
			'totorix_punishments, totorix_active_punishments, totorix_ban_names, totorix_ban_addresses'
		],
		[
			'Ränge, Rechte, LuckPerms-Log',
			'luckperms_players, luckperms_user_permissions, luckperms_groups, luckperms_group_permissions, luckperms_actions'
		],
		[
			'Transaktionen',
			'economy_logs, eco_gems_logs, eco_rep_logs, abilities_skillpoints_logs (+ *_balances)'
		],
		[
			'Belohnungen',
			'rewards_grants, rewards_counters, rankvoucher*, Agora pantheon_doc (crates:openings, pantebex:*, rankvoucher:*)'
		],
		[
			'Fortschritt',
			'progression_*, achievements_*, dailyreward_*, gempass_*, events_final_ranking, essentials_player_homes, streetshop_*, foundation_*'
		],
		[
			'Chat, Befehle, Log',
			'Agora pantheon_audit (id = UUIDv7, daraus die Zeit) + alle obigen Zeitstempel'
		],
		['Inventar-Sicherungen', 'husksync_user_data (nur Metadaten; Inhalt ist binär)']
	];
</script>

<Shell
	title="Hilfe"
	description="Was wo zu finden ist, typische Aufgaben Schritt für Schritt und die wichtigsten Begriffe."
>
	<div class="grid gap-6 lg:grid-cols-2">
		<div class="rounded-xl border bg-card p-5">
			<h2 class="mb-3 font-semibold">Die Bereiche</h2>
			<dl class="space-y-2 text-sm">
				{#each [['Übersicht', '', 'Wer ist online, neue Spieler, letzte Strafen und Käufe.'], ['Spieler', '/players', 'Liste aller Spieler; ein Klick öffnet das Profil mit allen Details in Reitern.'], ['Chat', '/chat', 'Öffentlicher Chat aller Server zum Nachlesen.'], ['Log', '/log', 'Alles zu einem Zeitpunkt: Chat, private Nachrichten, Befehle, Logins, Strafen, Geld, Ränge. Jedes Datum im Panel führt hierher.'], ['Strafen', '/punishments', 'Alle Strafen, wahlweise nur die aktiven.'], ['Crates', '/crates', 'Crate-Öffnungen und Schlüssel.'], ['Item-Preise', '/items', 'Shop-Preise und was viel verkauft wird.'], ['Wirtschaft', '/economy', 'Geld im Umlauf, wie es sich entwickelt, wie es verteilt ist und woher es kommt.'], ['Server', '/server', 'Ränge, Warps, Events und Rang-Änderungen.']] as [name, path, text] (name)}
					<div>
						<dt class="inline font-medium"><a class="link" href="{BASE}{path}">{name}</a>:</dt>
						<dd class="inline text-muted-foreground">{text}</dd>
					</div>
				{/each}
			</dl>
			<p class="mt-4 text-sm text-muted-foreground">
				Tipps: Jedes <span class="underline">Datum</span> ist anklickbar. Fährt man über einen Spielernamen,
				erscheint eine Vorschau. Fährt man über einen übersetzten Text, steht im Hinweis der Originalwert.
			</p>
		</div>

		<div class="rounded-xl border bg-card p-5">
			<h2 class="mb-3 font-semibold">Typische Aufgaben</h2>
			<div class="space-y-4 text-sm">
				{#each TASKS as [title, steps] (title)}
					<div>
						<h3 class="font-medium">{title}</h3>
						<ol class="mt-1 list-decimal space-y-0.5 pl-5 text-muted-foreground">
							{#each steps as s (s)}<li>{s}</li>{/each}
						</ol>
					</div>
				{/each}
			</div>
		</div>

		<div class="rounded-xl border bg-card p-5">
			<h2 class="mb-3 font-semibold">Begriffe</h2>
			<dl class="space-y-2 text-sm">
				{#each TERMS as [term, text] (term)}
					<div>
						<dt class="font-medium">{term}</dt>
						<dd class="text-muted-foreground">{text}</dd>
					</div>
				{/each}
			</dl>
		</div>

		<div class="rounded-xl border bg-card p-5">
			<h2 class="mb-1 font-semibold">Für Entwickler</h2>
			<p class="mb-3 text-sm text-muted-foreground">
				Oben rechts „Technische Details“ einschalten: dann stehen unter übersetzten Texten die
				Rohwerte (Reason-Strings, LuckPerms-Befehle, Bundle-IDs). Alles ist nur lesend; die
				Verbindungen laufen mit
				<code>default_transaction_read_only</code> und 8 s Timeout. Jede Seite lädt über
				<code>/api/v1/modules/totorix/…</code> (in der Atrium-API-Doku unter „Modul: totorix“).
				Unbekannte Werte werden nicht übersetzt, sondern roh angezeigt – neue Übersetzungen kommen
				in <code>shared/explain.ts</code>.
			</p>
			<table class="data">
				<thead><tr><th>Bereich</th><th>Tabellen (Plugin-DB, sofern nicht Agora)</th></tr></thead>
				<tbody>
					{#each SOURCES as [area, tables] (area)}
						<tr
							><td class="font-medium whitespace-nowrap">{area}</td><td class="font-mono text-xs"
								>{tables}</td
							></tr
						>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</Shell>

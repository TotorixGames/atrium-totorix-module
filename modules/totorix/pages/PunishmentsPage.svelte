<script lang="ts">
	import When from './components/When.svelte';
	import type { Row } from './api';
	import { dt, playerHref, recHref } from '../shared/format';
	import Pager from './components/Pager.svelte';
	const PTYPE = ['Ban', 'Mute', 'Warn', 'Kick'];
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
</script>

<Shell
	title="Strafen"
	description="Alle Bans, Mutes, Warns und Kicks, neueste zuerst. „Nur aktive“ zeigt, was gerade noch gilt. Klick auf das Datum zeigt, was davor passiert ist."
>
	<View api="/punishments">
		{#snippet children(data: Row)}
			<div class="mb-4 flex gap-2 text-sm">
				<a
					href="?"
					class="rounded-md border px-2 py-1 {data.active
						? 'border-border text-muted-foreground'
						: 'border-foreground/40'}">Alle</a
				>
				<a
					href="?active"
					class="rounded-md border px-2 py-1 {data.active
						? 'border-foreground/40'
						: 'border-border text-muted-foreground'}">Nur aktive</a
				>
			</div>
			<div class="rounded-xl border bg-card">
				<div class="overflow-x-auto">
					<table class="data">
						<thead
							><tr
								><th>#</th><th>Typ</th><th>Spieler</th><th>Grund</th><th>Von</th><th>Start</th><th
									>Ende</th
								><th>Status</th></tr
							></thead
						>
						<tbody>
							{#each data.rows as r (r.id)}
								<tr>
									<td><a class="link" href={recHref('punishment', r.id)}>{r.id}</a></td>
									<td>{PTYPE[r.type] ?? r.type}</td>
									<td
										>{#if r.victim_uuid}<a class="link" href={playerHref(r.victim_uuid)}
												>{r.victim_name ?? r.victim_uuid}</a
											>{:else}<span class="text-muted-foreground">IP</span>{/if}</td
									>
									<td class="text-sm">{r.reason}</td>
									<td class="text-muted-foreground">{r.operator_name ?? 'Konsole'}</td>
									<td><When v={r.start_time} player={r.victim_uuid} /></td>
									<td class="whitespace-nowrap">{r.end_time ? dt(r.end_time) : 'permanent'}</td>
									<td class="text-xs"
										>{#if r.revoked_at}<span class="text-muted-foreground">aufgehoben</span
											>{:else if r.aktiv}<span class="text-destructive">aktiv</span>{/if}</td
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
</Shell>

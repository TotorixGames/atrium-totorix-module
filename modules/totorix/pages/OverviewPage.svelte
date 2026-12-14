<script lang="ts">
	import type { Row } from './api';
	import { headUrl, ago, dt, num, playerHref, recHref, BASE } from '../shared/format';
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
	const PTYPE = ['Ban', 'Mute', 'Warn', 'Kick'];
</script>

<Shell
	title="Totorix"
	description="Was gerade auf dem Server los ist. Spieler finden: Name oben ins Suchfeld (oder Strg+K). Neu hier? Unter „Hilfe“ steht, was wo zu finden ist."
>
	<View api="/overview">
		{#snippet children(data: Row)}
			<div class="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
				{#each [['Online', data.online.length, `${BASE}/players`], ['Aktiv (24h)', data.stats.active24, `${BASE}/players`], ['Spieler gesamt', data.stats.players, `${BASE}/players`], ['Neu (7 Tage)', data.stats.new7, `${BASE}/players?sort=new`], ['Aktive Strafen', data.stats.activePunishments, `${BASE}/punishments?active`]] as [label, v, href] (label)}
					<a {href} class="rounded-xl border bg-card px-4 py-3 hover:border-foreground/30"
						><div class="text-xs text-muted-foreground">{label}</div>
						<div class="text-2xl font-semibold tabular-nums">{num(v)}</div></a
					>
				{/each}
			</div>

			<div class="grid gap-6 lg:grid-cols-3">
				<div class="rounded-xl border bg-card">
					<h2 class="px-5 py-4 font-semibold">
						Gerade online <span class="font-normal text-muted-foreground"
							>({data.online.length})</span
						>
					</h2>
					<div class="max-h-[60vh] overflow-y-auto">
						{#each data.online as o (o.player_id)}
							<a
								href={playerHref(o.player_id)}
								data-preview="/api/v1{BASE}/preview?q={o.player_id}"
								class="flex items-center gap-3 border-t border-border/60 px-5 py-2.5 hover:bg-muted/60"
							>
								<img
									src={headUrl(o.player_id, 4)}
									alt=""
									class="size-7 rounded bg-muted"
									loading="lazy"
								/>
								<span class="flex-1 text-sm">{o.name ?? o.player_id}</span>
								<span class="text-xs text-muted-foreground">{ago(o.session_start)}</span>
							</a>
						{:else}<p class="px-5 pb-4 text-sm text-muted-foreground">Niemand.</p>{/each}
					</div>
				</div>
				<div class="rounded-xl border bg-card">
					<h2 class="flex justify-between px-5 py-4 font-semibold">
						Letzte Strafen <a
							class="text-sm font-normal text-muted-foreground hover:text-foreground"
							href="{BASE}/punishments">Alle →</a
						>
					</h2>
					{#each data.punishments as p (p.id)}
						<a
							href={recHref('punishment', p.id)}
							class="block border-t border-border/60 px-5 py-2.5 hover:bg-muted/60"
						>
							<div class="text-sm">
								<span class="text-muted-foreground">{PTYPE[p.type]}</span>
								{p.victim_name ?? p.victim_uuid}
							</div>
							<div class="truncate text-xs text-muted-foreground">
								{p.reason} · {p.operator_name ?? 'Konsole'} · {dt(p.start_time)}
							</div>
						</a>
					{/each}
				</div>
				<div class="rounded-xl border bg-card">
					<h2 class="px-5 py-4 font-semibold">Crates & Tebex</h2>
					<div class="border-t border-border/60 px-5 py-2.5 text-sm">
						<a class="link" href="{BASE}/crates">{num(data.crateStats.today)} Openings in 24h</a>
						<span class="text-muted-foreground">· {num(data.crateStats.total)} gesamt</span>
					</div>
					{#each data.orders as o (o.id)}
						<a
							href={recHref('doc', 'pantebex:orders', o.id)}
							data-preview="/api/v1{BASE}/preview?q={o.id}"
							class="flex justify-between border-t border-border/60 px-5 py-2.5 hover:bg-muted/60"
						>
							<span class="font-mono text-xs">{o.id}</span><span
								class="text-xs text-muted-foreground">{ago(o.updated_at)}</span
							>
						</a>
					{/each}
				</div>
			</div>
		{/snippet}
	</View>
</Shell>

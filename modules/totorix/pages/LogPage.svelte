<script lang="ts">
	import type { Row } from './api';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import { API, headUrl, playerHref } from '../shared/format';
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
	import Human from './components/Human.svelte';

	const time = new Intl.DateTimeFormat('de-DE', {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		timeZone: 'Europe/Berlin'
	});
	const day = new Intl.DateTimeFormat('de-DE', {
		weekday: 'long',
		day: '2-digit',
		month: 'long',
		year: 'numeric',
		timeZone: 'Europe/Berlin'
	});
	const COLORS: Record<string, string> = {
		chat: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
		msg: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
		cmd: 'bg-muted text-muted-foreground',
		session: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
		switch: 'bg-muted text-muted-foreground',
		punish: 'bg-red-500/15 text-red-700 dark:text-red-300',
		money: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
		perms: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
		reward: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
		crate: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
		other: 'bg-muted text-muted-foreground'
	};

	const link = (set: Record<string, string | null>) => {
		const u = new URLSearchParams(page.url.search);
		for (const [k, v] of Object.entries(set)) {
			if (v === null) u.delete(k);
			else u.set(k, v);
		}
		return `?${u}`;
	};
	const toggleSrc = (data: Row, s: string) => {
		const all = Object.keys(data.sources);
		const on = new Set<string>(data.active);
		if (on.has(s)) on.delete(s);
		else on.add(s);
		return link({ src: on.size === 0 || on.size === all.length ? null : [...on].join(',') });
	};
	const only = (s: string) => link({ src: s });
	// datetime-local arbeitet in lokaler Zeit
	const local = (d: Date) =>
		new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
	const jump = (e: Event) => {
		const v = (e.currentTarget as HTMLInputElement).value;
		if (v) location.search = link({ t: new Date(v).toISOString() });
	};
	const center = () => () => {
		tick().then(() => document.getElementById('log-anchor')?.scrollIntoView({ block: 'center' }));
	};
</script>

<Shell
	title="Gesamt-Log"
	description="Alles, was um einen Zeitpunkt herum passiert ist – Chat, private Nachrichten, Befehle, Logins, Strafen, Konto, Ränge, Belohnungen, Crates."
>
	<View api="/log">
		{#snippet children(data: Row)}
			<div class="mb-4 flex flex-wrap items-center gap-2 text-sm">
				<input
					type="datetime-local"
					class="rounded-md border bg-background px-2 py-1"
					value={local(data.t)}
					onchange={jump}
					aria-label="Zeitpunkt"
				/>
				<a href={link({ t: null })} class="rounded-md border px-2 py-1 text-muted-foreground"
					>Jetzt</a
				>
				{#if data.player}
					<span
						class="ml-2 flex items-center gap-1.5 rounded-md border border-foreground/40 px-2 py-1"
					>
						<img src={headUrl(data.player, 2)} alt="" class="size-4 rounded-sm" />
						<a class="link" href={playerHref(data.player)}>{data.playerName ?? data.player}</a>
						<a
							href={link({ player: null })}
							class="text-muted-foreground hover:text-foreground"
							title="Filter entfernen">✕</a
						>
					</span>
				{/if}
			</div>
			<div class="mb-4 flex flex-wrap gap-1.5 text-xs">
				{#each Object.entries(data.sources) as [k, label] (k)}
					<span
						class="inline-flex overflow-hidden rounded-md border {data.active.includes(k)
							? ''
							: 'opacity-50'}"
					>
						<a
							href={toggleSrc(data, k)}
							class="px-2 py-1 {data.active.includes(k) ? COLORS[k] : ''}">{label}</a
						>
						<a
							href={only(k)}
							class="border-l px-1.5 py-1 text-muted-foreground hover:text-foreground"
							title="Nur {label}">nur</a
						>
					</span>
				{/each}
			</div>

			<div class="rounded-xl border bg-card text-sm" {@attach center()}>
				{#if data.entries.length}
					<a
						class="block border-b px-4 py-2 text-center text-xs text-muted-foreground hover:text-foreground"
						href={link({ t: new Date(data.entries[0].at).toISOString() })}>↑ Früher</a
					>
				{/if}
				{#each data.entries as e, i (e.key)}
					{#if i === data.anchor}
						<div
							id="log-anchor"
							class="border-y border-primary/50 bg-primary/5 px-4 py-1 text-center text-xs text-primary"
						>
							▼ {day.format(data.t)}, {time.format(data.t)}
						</div>
					{/if}
					{#if i === 0 || day.format(e.at) !== day.format(data.entries[i - 1].at)}
						<div
							class="sticky top-0 z-10 bg-popover/95 px-4 py-1.5 text-center text-xs text-muted-foreground"
						>
							{day.format(e.at)}
						</div>
					{/if}
					<div class="flex items-start gap-3 px-4 py-1 hover:bg-muted/60">
						<a
							href={link({ t: new Date(e.at).toISOString() })}
							class="shrink-0 pt-0.5 font-mono text-xs text-muted-foreground tabular-nums hover:text-foreground"
							title="Hier zentrieren">{time.format(e.at)}</a
						>
						<span
							class="w-24 shrink-0 rounded px-1.5 py-0.5 text-center text-[11px] {COLORS[e.src]}"
							>{data.sources[e.src]}</span
						>
						{#if e.player}
							<span class="flex w-40 shrink-0 items-center gap-1.5 truncate">
								<img
									src={headUrl(e.player, 2)}
									alt=""
									class="size-4 rounded-sm bg-muted"
									loading="lazy"
								/>
								<a
									href={playerHref(e.player)}
									data-preview="{API}/preview?q={e.player}"
									class="truncate font-medium">{e.name ?? e.player.slice(0, 8)}</a
								>
								{#if !data.player}<a
										href={link({ player: e.player })}
										class="text-[10px] text-muted-foreground hover:text-foreground"
										title="Nur diesen Spieler zeigen">filtern</a
									>{/if}
							</span>
						{:else}<span class="w-40 shrink-0"></span>{/if}
						<span class="min-w-0 break-words whitespace-pre-wrap"
							>{#if e.href}<a class="hover:underline" href={e.href}
									><Human text={e.text} raw={e.raw} /></a
								>{:else}<Human text={e.text} raw={e.raw} />{/if}</span
						>
					</div>
				{:else}
					<p class="p-4 text-muted-foreground">Keine Einträge.</p>
				{/each}
				{#if data.entries.length && data.anchor === data.entries.length}
					<div
						id="log-anchor"
						class="border-t border-primary/50 px-4 py-1 text-center text-xs text-primary"
					>
						▼ {day.format(data.t)}, {time.format(data.t)} – danach nichts mehr
					</div>
				{/if}
				{#if data.entries.length}
					<a
						class="block border-t px-4 py-2 text-center text-xs text-muted-foreground hover:text-foreground"
						href={link({ t: new Date(data.entries.at(-1).at).toISOString() })}>↓ Später</a
					>
				{/if}
			</div>
		{/snippet}
	</View>
</Shell>

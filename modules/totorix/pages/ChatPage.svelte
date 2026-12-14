<script lang="ts">
	import type { Row } from './api';
	import { headUrl, playerHref, API, logHref } from '../shared/format';
	import { page } from '$app/state';
	import { tick } from 'svelte';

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
	const link = (set: Record<string, string | null>) => {
		const u = new URLSearchParams(page.url.search);
		for (const k of ['before', 'after', 'at']) u.delete(k);
		for (const [k, v] of Object.entries(set)) {
			if (v === null) u.delete(k);
			else u.set(k, v);
		}
		return `?${u}`;
	};
	const toggle = (k: string, v: string | null) =>
		link({ [k]: page.url.searchParams.get(k) === v ? null : v });

	// Wie ein Chat: unten bei den neuesten starten; beim Springen die Nachricht zentrieren.
	const scroll = (data: { at: string | null; scrollEnd: boolean }) => () => {
		const target = data.at ? `m-${data.at}` : data.scrollEnd ? 'chat-end' : null;
		if (target)
			tick().then(() =>
				document.getElementById(target)?.scrollIntoView({ block: data.at ? 'center' : 'end' })
			);
	};
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
</script>

<Shell
	title="Chat"
	description="Der öffentliche Chat aller Server. Klick auf die Uhrzeit = Link auf genau diese Nachricht; „Log“ zeigt alles, was zu der Zeit sonst passiert ist."
>
	<View api="/chat">
		{#snippet children(data: Row)}
			<div class="mb-4 flex flex-wrap items-center gap-2">
				<a
					href={link({ server: null })}
					class="rounded-md border px-2 py-1 text-sm {data.server
						? 'border-border text-muted-foreground'
						: 'border-foreground/40'}">Alle Server</a
				>
				{#each data.servers as s (s)}
					<a
						href={link({ server: s })}
						class="rounded-md border px-2 py-1 text-sm {data.server === s
							? 'border-foreground/40'
							: 'border-border text-muted-foreground'}">{s}</a
					>
				{/each}
				<a
					href={toggle('events', '')}
					class="ml-auto rounded-md border px-2 py-1 text-sm {data.events
						? 'border-foreground/40'
						: 'border-border text-muted-foreground'}">Joins / Quits / Wechsel</a
				>
			</div>

			<div class="rounded-xl border bg-card font-mono text-sm" {@attach scroll(data)}>
				{#if data.lines.length}
					<a
						class="block border-b border-border px-4 py-2 text-center text-xs text-muted-foreground hover:text-foreground"
						href={link({ before: data.lines[0].id })}>↑ Ältere Nachrichten</a
					>
				{/if}
				{#each data.lines as l, i (l.id)}
					{#if i === 0 || day.format(l.at) !== day.format(data.lines[i - 1].at)}
						<div
							class="sticky top-0 z-10 bg-popover/95 px-4 py-1.5 text-center font-sans text-xs text-muted-foreground"
						>
							{day.format(l.at)}
						</div>
					{/if}
					<div
						id="m-{l.id}"
						class="group flex items-start gap-3 px-4 py-1 {l.id === data.at
							? 'bg-primary/10'
							: 'hover:bg-muted/60'} {l.action !== 'pantheon:chat' ? 'text-muted-foreground' : ''}"
					>
						<a
							href={link({ at: l.id })}
							class="shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums hover:text-foreground"
							title="Hierhin springen (Link teilbar)">{time.format(l.at)}</a
						>
						<a
							href={logHref(l.at)}
							class="shrink-0 pt-0.5 font-sans text-[11px] text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground"
							title="Gesamt-Log um diesen Zeitpunkt">Log</a
						>
						<span
							class="w-24 shrink-0 truncate pt-0.5 font-sans text-[11px] text-muted-foreground/70"
							>{l.server.replace('prod_', '')}</span
						>
						{#if l.player}
							<a
								href={playerHref(l.player)}
								data-preview="{API}/preview?q={l.player}"
								class="flex shrink-0 items-center gap-1.5 font-sans font-medium {l.action ===
								'pantheon:chat'
									? 'text-primary'
									: ''}"
							>
								<img
									src={headUrl(l.player, 2)}
									alt=""
									class="size-4 rounded-sm bg-muted"
									loading="lazy"
								/>{l.name ?? l.player.slice(0, 8)}
							</a>
						{/if}
						<span
							class="min-w-0 break-words whitespace-pre-wrap {l.action === 'pantheon:chat'
								? 'text-foreground'
								: 'italic'}">{l.text}</span
						>
					</div>
				{:else}
					<p class="p-4 font-sans text-muted-foreground">Keine Nachrichten.</p>
				{/each}
				{#if data.lines.length}
					<a
						class="block border-t border-border px-4 py-2 text-center text-xs text-muted-foreground hover:text-foreground"
						href={link({ after: data.lines.at(-1)!.id })}>↓ Neuere Nachrichten</a
					>
				{/if}
				<span id="chat-end"></span>
			</div>
		{/snippet}
	</View>
</Shell>

<script lang="ts">
	// Globale Hover-Vorschau für alle Elemente mit data-preview="<API>/preview?…" (Antwort { data }).
	import { headUrl } from '../../shared/format';

	type Preview = {
		kind: string;
		title: string;
		player?: { id: string; name: string } | null;
		fields: [string, string][];
		lines?: {
			id: string;
			at: string;
			name: string | null;
			player: string | null;
			server: string;
			text: string;
		}[];
		focus?: string;
	};
	const cache = new Map<string, Promise<Preview>>();
	let data = $state<Preview | null>(null);
	let pos = $state({ x: 0, y: 0, above: false });
	let timer: ReturnType<typeof setTimeout> | undefined;
	let current: Element | null = null;
	const time = new Intl.DateTimeFormat('de-DE', {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		timeZone: 'Europe/Berlin'
	});

	function over(e: MouseEvent) {
		const el = (e.target as Element).closest?.('[data-preview]');
		if (el === current) return;
		current = el;
		clearTimeout(timer);
		data = null;
		if (!el) return;
		const url = el.getAttribute('data-preview')!;
		timer = setTimeout(async () => {
			if (!cache.has(url))
				cache.set(
					url,
					fetch(url).then((r) => (r.ok ? r.json().then((j) => j.data) : Promise.reject(r.status)))
				);
			try {
				const d = await cache.get(url)!;
				if (current !== el) return;
				const r = el.getBoundingClientRect();
				const above = r.bottom > innerHeight * 0.6;
				pos = {
					x: Math.max(8, Math.min(r.left, innerWidth - 440)),
					y: above ? innerHeight - r.top + 6 : r.bottom + 6,
					above
				};
				data = d;
			} catch {
				cache.delete(url);
			}
		}, 250);
	}
</script>

<svelte:document onmouseover={over} />

{#if data}
	<div
		class="pointer-events-none fixed z-50 w-[430px] rounded-xl border border-border bg-popover p-3 text-sm shadow-2xl"
		style="left:{pos.x}px; {pos.above ? `bottom:${pos.y}px` : `top:${pos.y}px`}"
	>
		<div class="text-xs text-muted-foreground">{data.kind}</div>
		<div class="mb-2 flex items-center gap-2 font-mono text-sm font-semibold break-all">
			{#if data.kind === 'Spieler' && data.player}<img
					src={headUrl(data.player.id, 3)}
					alt=""
					class="size-6 rounded-sm"
				/>{/if}{data.title}
		</div>
		{#if data.player && data.kind !== 'Spieler'}
			<div class="mb-2 flex items-center gap-2">
				<img src={headUrl(data.player.id, 2)} alt="" class="size-5 rounded-sm" />{data.player.name}
			</div>
		{/if}
		{#each data.fields as [k, v] (k)}
			<div class="grid grid-cols-[8rem_1fr] gap-2 py-0.5 text-xs">
				<span class="text-muted-foreground">{k}</span><span class="break-words">{v}</span>
			</div>
		{/each}
		{#if data.lines}
			<div class="font-mono text-xs">
				{#each data.lines as l (l.id)}
					<div class="py-0.5 {l.id === data.focus ? 'rounded bg-primary/10 px-1' : ''}">
						<span class="text-muted-foreground">{time.format(new Date(l.at))}</span>
						<span class="font-sans font-medium text-primary">{l.name ?? '?'}</span>
						<span class="text-foreground">{l.text}</span>
					</div>
				{/each}
			</div>
		{/if}
	</div>
{/if}

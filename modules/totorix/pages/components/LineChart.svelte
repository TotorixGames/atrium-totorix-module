<script lang="ts">
	// Einfacher Linienchart (eine Serie) mit Crosshair-Tooltip. Werte: Kontostand am Ende jedes Buckets.
	import { num } from '../../shared/format';
	let {
		points,
		label,
		hourly = false,
		selected = null,
		onpick
	}: {
		points: { t: Date; v: number; n: number }[];
		label: string;
		hourly?: boolean;
		selected?: string | null;
		onpick?: (p: { t: Date }) => void;
	} = $props();

	let w = $state(800);
	const h = 240,
		pad = { l: 64, r: 12, t: 12, b: 28 };
	let hover = $state<number | null>(null);

	const xs = $derived(points.map((p) => +p.t));
	const x0 = $derived(Math.min(...xs)),
		x1 = $derived(Math.max(...xs));
	const vals = $derived(points.map((p) => p.v));
	const y0 = $derived(Math.min(0, ...vals)),
		y1 = $derived(Math.max(...vals, y0 + 1));
	const sx = (t: number) => pad.l + ((t - x0) / Math.max(1, x1 - x0)) * (w - pad.l - pad.r);
	const sy = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0)) * (h - pad.t - pad.b);
	// Treppe: der Saldo bleibt bis zum nächsten Bucket konstant.
	const path = $derived(
		points
			.map((p, i) =>
				i
					? `H${sx(+p.t).toFixed(1)}V${sy(p.v).toFixed(1)}`
					: `M${sx(+p.t).toFixed(1)},${sy(p.v).toFixed(1)}`
			)
			.join('')
	);
	const yTicks = $derived([0, 1, 2, 3].map((i) => y0 + ((y1 - y0) * i) / 3));
	const xTicks = $derived(
		points.length > 1 ? [0, 1, 2, 3, 4].map((i) => x0 + ((x1 - x0) * i) / 4) : xs
	);
	const fmtX = (t: number) =>
		new Date(t).toLocaleDateString('de-DE', {
			timeZone: 'Europe/Berlin',
			...(hourly
				? { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }
				: { day: '2-digit', month: '2-digit', year: '2-digit' })
		});
	const compact = new Intl.NumberFormat('de-DE', { notation: 'compact', maximumFractionDigits: 1 });

	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect();
		const t = x0 + ((e.clientX - r.left - pad.l) / (w - pad.l - pad.r)) * (x1 - x0);
		let best = 0;
		for (let i = 1; i < xs.length; i++)
			if (Math.abs(xs[i]! - t) < Math.abs(xs[best]! - t)) best = i;
		hover = best;
	}

	// Tastatur: ←/→ wählt den Bucket, Enter öffnet ihn.
	function key(e: KeyboardEvent) {
		if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
			e.preventDefault();
			hover = Math.max(
				0,
				Math.min(points.length - 1, (hover ?? points.length - 1) + (e.key === 'ArrowLeft' ? -1 : 1))
			);
		} else if (e.key === 'Enter' && hover !== null) onpick?.(points[hover]!);
	}
</script>

<div class="relative" bind:clientWidth={w}>
	{#if points.length}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex (tabindex nur mit onpick, dann ist role="button") -->
		<svg
			width={w}
			height={h}
			role={onpick ? 'button' : 'img'}
			tabindex={onpick ? 0 : undefined}
			aria-label="Verlauf {label}{onpick
				? ' – Pfeiltasten wählen einen Bucket, Enter zeigt seine Transaktionen'
				: ''}"
			onpointermove={move}
			onpointerleave={() => (hover = null)}
			onclick={() => hover !== null && onpick?.(points[hover]!)}
			onkeydown={key}
			onblur={() => (hover = null)}
			class="block touch-none outline-none focus-visible:ring-2 focus-visible:ring-ring {onpick
				? 'cursor-pointer'
				: ''}"
		>
			{#each yTicks as v (v)}
				<line x1={pad.l} x2={w - pad.r} y1={sy(v)} y2={sy(v)} class="stroke-border" />
				<text
					x={pad.l - 8}
					y={sy(v)}
					dy="0.32em"
					text-anchor="end"
					class="fill-muted-foreground text-[11px] tabular-nums">{compact.format(v)}</text
				>
			{/each}
			{#each xTicks as t, i (t)}
				<text
					x={sx(t)}
					y={h - 8}
					text-anchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}
					class="fill-muted-foreground text-[11px]">{fmtX(t)}</text
				>
			{/each}
			{#if selected}
				{@const s = points.find((p) => p.t.toISOString() === selected)}
				{#if s}<line
						x1={sx(+s.t)}
						x2={sx(+s.t)}
						y1={pad.t}
						y2={h - pad.b}
						stroke="#f59e0b"
						stroke-width="2"
					/>{/if}
			{/if}
			<path d={path} fill="none" stroke="#338ced" stroke-width="2" stroke-linejoin="round" />
			{#if hover !== null}
				{@const p = points[hover]!}
				<line
					x1={sx(+p.t)}
					x2={sx(+p.t)}
					y1={pad.t}
					y2={h - pad.b}
					class="stroke-muted-foreground"
					stroke-dasharray="3 3"
				/>
				<circle
					cx={sx(+p.t)}
					cy={sy(p.v)}
					r="4"
					fill="#338ced"
					class="stroke-background"
					stroke-width="2"
				/>
			{/if}
		</svg>
		{#if hover !== null}
			{@const p = points[hover]!}
			<div
				class="pointer-events-none absolute top-2 rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-lg"
				style="left:{Math.min(sx(+p.t) + 12, w - 180)}px"
			>
				<div class="text-sm font-semibold tabular-nums">{num(p.v)}</div>
				<div class="text-muted-foreground">{label} · {fmtX(+p.t)}</div>
				<div class="text-muted-foreground">
					{p.n} Transaktionen im {hourly ? 'Stunden' : 'Tages'}-Bucket
				</div>
				{#if onpick}<div class="text-muted-foreground">Klicken für Details</div>{/if}
			</div>
		{/if}
	{:else}
		<p class="p-6 text-sm text-muted-foreground">Keine Transaktionen.</p>
	{/if}
</div>

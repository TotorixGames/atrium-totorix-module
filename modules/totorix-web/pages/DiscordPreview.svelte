<script lang="ts">
	/**
	 * Approximation of the Discord message (embed) in the editor. Renders only the markdown the message builder
	 * produces: bold, italics, underline, strike, inline code, code blocks, links, quotes and escapes.
	 */
	import type { DiscordPayload } from './helpers';

	let { payload }: { payload: DiscordPayload } = $props();

	/** Atrium's CSP only allows own images: external ones (the logo) appear as a brand-coloured placeholder */
	const local = (url?: string) => !!url && (url.startsWith('/') || url.startsWith(location.origin));

	const escapeHtml = (t: string) =>
		t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

	function inline(text: string): string {
		// Escaped markdown characters are protected first, then restored as plain text
		const escaped: string[] = [];
		let t = text.replace(/\\([\\*_~`|[\]<>#])/g, (_m, c: string) => {
			escaped.push(c);
			return `\u0000${escaped.length - 1}\u0000`;
		});
		t = escapeHtml(t)
			.replace(/`([^`]+)`/g, '<code class="rounded bg-black/30 px-1">$1</code>')
			.replace(
				/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
				'<a href="$2" target="_blank" rel="noopener noreferrer" class="text-sky-400 hover:underline">$1</a>'
			)
			.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
			.replace(/__(.+?)__/g, '<u>$1</u>')
			.replace(/~~(.+?)~~/g, '<s>$1</s>')
			.replace(/\*(.+?)\*/g, '<em>$1</em>');
		return t.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => escapeHtml(escaped[Number(i)] ?? ''));
	}

	function render(markdown: string): string {
		const out: string[] = [];
		const blocks = markdown.split(/```\n?/);
		blocks.forEach((block, i) => {
			if (i % 2 === 1) {
				out.push(`<pre class="my-1 rounded bg-black/30 p-2 text-xs">${escapeHtml(block)}</pre>`);
				return;
			}
			for (const line of block.split('\n')) {
				if (line.startsWith('> ') || line === '>') {
					out.push(
						`<div class="border-l-4 border-zinc-500 pl-2">${inline(line.slice(2)) || '&nbsp;'}</div>`
					);
				} else out.push(`<div>${inline(line) || '&nbsp;'}</div>`);
			}
		});
		return out.join('');
	}

	const hex = (color?: number) => `#${(color ?? 0x71717a).toString(16).padStart(6, '0')}`;
	const time = (iso?: string) =>
		iso
			? new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' }).format(
					new Date(iso)
				)
			: '';
	const main = $derived(payload.embeds[0]);
	const gallery = $derived(payload.embeds.filter((e) => e.image).length);
	const rest = $derived(payload.embeds.slice(1).filter((e) => e.description));
</script>

<div class="rounded-md bg-[#313338] p-4 text-sm text-zinc-200">
	<div class="flex gap-3">
		{#if local(payload.avatar_url)}
			<img src={payload.avatar_url} alt="" class="size-10 shrink-0 rounded-full" />
		{:else if payload.avatar_url}
			{@render logo('size-10 text-base')}
		{:else}
			<div class="size-10 shrink-0 rounded-full bg-zinc-600"></div>
		{/if}
		<div class="min-w-0 flex-1 space-y-1">
			<div>
				<span class="font-semibold text-white">{payload.username ?? 'Webhook'}</span>
				<span class="ml-1 rounded bg-indigo-500 px-1 text-[10px] font-semibold text-white">APP</span
				>
			</div>
			{#if payload.content}
				<div class="w-fit rounded bg-indigo-500/30 px-1 text-indigo-200">@Rolle</div>
			{/if}
			{#if main}
				<div
					class="max-w-xl rounded border-l-4 bg-[#2b2d31] p-3"
					style:border-left-color={hex(main.color)}
				>
					<div class="flex gap-3">
						<div class="min-w-0 flex-1 space-y-2">
							{#if main.author}
								<div class="flex items-center gap-2 text-xs font-semibold text-white">
									{#if local(main.author.icon_url)}
										<img src={main.author.icon_url} alt="" class="size-6 rounded-full" />
									{:else if main.author.icon_url}
										{@render logo('size-6 text-xs')}
									{/if}
									{main.author.name}
								</div>
							{/if}
							{#if main.title}
								<div class="font-semibold text-sky-400">{main.title}</div>
							{/if}
							{#if main.description}
								<!-- eslint-disable-next-line svelte/no-at-html-tags -- own renderer, all text HTML-escaped -->
								<div class="leading-snug break-words">{@html render(main.description)}</div>
							{/if}
							{#each rest as embed, i (i)}
								<!-- eslint-disable-next-line svelte/no-at-html-tags -- own renderer, all text HTML-escaped -->
								<div class="leading-snug break-words">{@html render(embed.description ?? '')}</div>
							{/each}
						</div>
						{#if main.thumbnail && local(main.thumbnail.url)}
							<img src={main.thumbnail.url} alt="" class="size-20 shrink-0 rounded" />
						{:else if main.thumbnail}
							{@render logo('size-20 text-3xl rounded')}
						{/if}
					</div>
					{#if gallery}
						<div
							class="mt-2 flex h-24 items-center justify-center rounded bg-black/30 text-xs text-zinc-400"
						>
							{gallery === 1 ? '1 Bild' : `${gallery} Bilder`} aus dem Eintrag
						</div>
					{/if}
					{#if main.footer}
						<div class="mt-2 flex items-center gap-2 text-xs text-zinc-400">
							{#if local(main.footer.icon_url)}
								<img src={main.footer.icon_url} alt="" class="size-5 rounded-full" />
							{:else if main.footer.icon_url}
								{@render logo('size-5 text-[10px]')}
							{/if}
							{main.footer.text}{main.timestamp ? ` • ${time(main.timestamp)}` : ''}
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</div>
</div>

{#snippet logo(size: string)}
	<div
		class="flex shrink-0 items-center justify-center rounded-full bg-[#ff611d] font-bold text-white {size}"
		title="Totorix-Logo (in Discord als Bild)"
	>
		T
	</div>
{/snippet}

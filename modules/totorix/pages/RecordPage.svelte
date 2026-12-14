<script lang="ts">
	import type { Row } from './api';
	import { headUrl, playerHref } from '../shared/format';
	import Fields from './components/Fields.svelte';
	import DataTable from './components/DataTable.svelte';
	import Shell from './components/Shell.svelte';
	import View from './components/View.svelte';
</script>

<Shell title="Datensatz">
	<View api="/record">
		{#snippet children(data: Row)}
			{@const r = data.record}
			<div class="mb-6">
				<div class="text-sm text-muted-foreground">{r.kind}</div>
				<h1 class="font-mono text-xl font-semibold break-all">{r.title}</h1>
			</div>

			{#if r.player || r.links?.length}
				<div class="mb-6 flex flex-wrap gap-3">
					{#if r.player}
						<a
							href={playerHref(r.player)}
							class="rounded-xl border bg-card flex items-center gap-3 px-4 py-3 hover:border-foreground/30"
						>
							<img src={headUrl(r.player, 4)} alt="" class="size-8 rounded bg-muted" />
							<span
								><span class="block text-sm font-semibold"
									>{data.playerName ?? 'Unbekannter Spieler'}</span
								><span class="font-mono text-xs text-muted-foreground">{r.player}</span></span
							>
						</a>
					{/if}
					{#each r.links ?? [] as l (l.href)}<a
							href={l.href}
							class="rounded-xl border bg-card flex items-center px-4 py-3 text-sm hover:border-foreground/30"
							>{l.label} →</a
						>{/each}
				</div>
			{/if}

			{#if Object.keys(r.fields).length}<div class="rounded-xl border bg-card mb-6">
					<Fields data={r.fields} />
				</div>{/if}

			{#each r.sections as s (s.title)}
				<div class="rounded-xl border bg-card mb-6">
					<h2 class="px-5 py-4 font-semibold">
						{s.title} <span class="font-normal text-muted-foreground">({s.rows.length})</span>
					</h2>
					<DataTable rows={s.rows} />
				</div>
			{/each}
		{/snippet}
	</View>
</Shell>

<script lang="ts">
	import { dailyText } from '../../shared/explain';
	import type { Row } from '../api';
	import { dt, num, duration } from '../../shared/format';
	import Fields from '../components/Fields.svelte';
	import DataTable from '../components/DataTable.svelte';
	import View from '../components/View.svelte';

	let { player }: { player: Row } = $props();
</script>

{#snippet block(title: string, rows: Record<string, unknown>[] | null, scroll = false)}
	<div class="rounded-xl border bg-card">
		<h2 class="px-5 py-4 font-semibold">
			{title}
			{#if rows}<span class="font-normal text-muted-foreground">({rows.length})</span>{/if}
		</h2>
		{#if rows}
			<div class={scroll ? 'max-h-96 overflow-y-auto' : ''}><DataTable {rows} /></div>
		{:else}
			<p class="px-5 pb-4 text-sm text-muted-foreground">Nicht verfügbar.</p>
		{/if}
	</div>
{/snippet}

<View api="/players/{player.id}/progress" query={false}>
	{#snippet children(data: Row)}
		<div class="grid gap-6 lg:grid-cols-2">
			<div class="rounded-xl border bg-card">
				<h2 class="px-5 py-4 font-semibold">Steckbrief</h2>
				<Fields
					data={{
						...data.info,
						'Daily-Streak': data.daily
							? `${data.daily.current_streak} (Rekord ${data.daily.longest_streak}, ${data.daily.streak_savers} Saver)`
							: null,
						// Epoch-Millis (oder schon Date) → Datum
						'Letzter Daily-Claim': data.daily?.last_claim_timestamp
							? new Date(Number(data.daily.last_claim_timestamp))
							: null
					}}
				/>
			</div>
			{@render block(
				'Skills',
				data.skills.map((s: Row) => ({
					Skill: s.skill_id,
					EXP: num(s.skill_exp),
					Level: s.rewarded_level,
					Aktualisiert: s.updated_at
				}))
			)}
			{@render block(
				'Gempass',
				data.gempass?.map((g: Row) => ({
					Saison: g.season_id,
					XP: num(g.xp),
					Premium: g.premium_state,
					'Premium seit': g.premium_at,
					Belohnungen: (data.gempassClaims ?? [])
						.filter((c: Row) => c.season_id === g.season_id)
						.map((c: Row) => `${c.track}: ${c.claims} (bis Lvl ${c.max_level})`)
						.join(', ')
				})) ?? null
			)}
			{@render block(
				'Event-Platzierungen',
				data.events?.map((e: Row) => ({
					Event: e.module_key,
					Platz: e.player_rank,
					Ergebnis: duration(e.score_millis)
				})) ?? null
			)}
			{@render block(
				'Achievements erhalten',
				data.achievements?.map((a: Row) => ({
					Belohnung: a.reward_id,
					Version: a.version,
					Zeit: a.granted_time
				})) ?? null,
				true
			)}
			{@render block(
				'Achievement-Fortschritt',
				data.achievementProgress?.map((a: Row) => ({
					Ziel: a.target_id,
					Fortschritt: a.progress,
					Aktualisiert: a.last_updated
				})) ?? null,
				true
			)}
			{@render block(
				'Daily-Logins (letzte 30)',
				data.dailyHistory?.map((d: Row) => ({
					Tag: dt(d.date).split(',')[0],
					Ergebnis: dailyText(d.daily_result),
					Belohnung: d.reward
				})) ?? null,
				true
			)}
			{@render block(
				'Verkäufe (30 Tage)',
				data.sales?.map((s: Row) => ({
					Item: s.identity,
					Menge: num(s.sold),
					Zuletzt: dt(s.last).split(',')[0]
				})) ?? null,
				true
			)}
			{@render block(
				'Homes',
				data.homes?.map((h: Row) => ({ Name: h.name, Ort: h.location })) ?? null,
				true
			)}
			{@render block(
				'Streetshop',
				data.shops?.map((s: Row) => ({
					Shop: s.shop_id,
					Welt: s.world,
					Position: `${s.x} / ${s.y} / ${s.z}`,
					Erstellt: s.created_at
				})) ?? null
			)}
			{@render block(
				'Zähler (Plots, Homes …)',
				data.counters?.map((c: Row) => ({
					Zähler: c.counter_id,
					Wert: c.value,
					Aktualisiert: c.updated_at
				})) ?? null
			)}
			{@render block(
				'Bug-Zertifikate',
				data.certificates?.map((c: Row) => ({
					Edition: c.edition,
					Bug: c.bug,
					Status: c.status,
					Ausgestellt: c.issued_at,
					Von: c.issuer_name
				})) ?? null
			)}
		</div>
	{/snippet}
</View>

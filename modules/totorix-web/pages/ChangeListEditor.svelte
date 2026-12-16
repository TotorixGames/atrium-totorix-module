<script lang="ts">
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste';
	import ListPlus from '@lucide/svelte/icons/list-plus';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { SelectField } from '$lib/components/ui/select-field';
	import { Textarea } from '$lib/components/ui/textarea';
	import {
		CHANGE_KIND_LABELS,
		CHANGE_KIND_PREFIX,
		CHANGE_KINDS,
		type ChangeKind,
		type ChangeSection,
		parseChangelogText
	} from '../schemas';

	let {
		sections = $bindable(),
		error = ''
	}: {
		/** Edited in place; empty detail lines are removed by the page before saving */
		sections: ChangeSection[];
		error?: string;
	} = $props();

	let pasteOpen = $state(false);
	let pasteText = $state('');
	let pasteError = $state('');
	/** Items whose detail field is open although it is still empty ("section:item") */
	let openDetails = $state<Record<string, boolean>>({});

	const kindOptions = CHANGE_KINDS.map((k) => ({
		value: k,
		label: `${CHANGE_KIND_PREFIX[k]} ${CHANGE_KIND_LABELS[k]}`
	}));

	const newItem = (kind: ChangeKind = 'added') => ({ kind, text: '', details: [] as string[] });

	function addSection() {
		sections.push({ emoji: '', title: '', items: [newItem()] });
	}

	function move<T>(list: T[], index: number, by: -1 | 1) {
		const target = index + by;
		if (target < 0 || target >= list.length) return;
		const [entry] = list.splice(index, 1);
		if (entry !== undefined) list.splice(target, 0, entry);
	}

	function applyPaste(mode: 'replace' | 'append') {
		const parsed = parseChangelogText(pasteText);
		if (!parsed.length) {
			pasteError = 'Keine Punkte erkannt: Zeilen müssen mit [+], [-], [~] oder [✓] beginnen.';
			return;
		}
		sections = mode === 'replace' ? parsed : [...sections, ...parsed];
		pasteText = '';
		pasteError = '';
		pasteOpen = false;
	}
</script>

<div class="space-y-3">
	<div class="flex flex-wrap gap-2">
		<Button type="button" variant="outline" size="sm" onclick={() => (pasteOpen = !pasteOpen)}>
			<ClipboardPaste class="size-4" /> Aus Text übernehmen
		</Button>
	</div>

	{#if pasteOpen}
		<div class="space-y-2 rounded-md border bg-muted/30 p-3">
			<p class="text-sm text-muted-foreground">
				Changelog als Text einfügen, z. B. einen alten Discord-Post. Zeilen mit <code>[+]</code>,
				<code>[-]</code>, <code>[~]</code> oder <code>[✓]</code> werden Punkte, die Zeilen direkt darunter
				deren Unterpunkte, alle anderen Zeilen Überschriften (ein Emoji vorne wird übernommen).
			</p>
			<Textarea
				bind:value={pasteText}
				rows={10}
				class="font-mono text-sm"
				placeholder={'🏆 Achievements\n[+] Man kann nun Skills durch Achievements erlangen:\n„Goldfieber“ (Baue 1000 Gold ab)\n\nWeiteres\n[-] Alter Befehl /xyz entfernt'}
			/>
			{#if pasteError}<p class="text-sm text-destructive">{pasteError}</p>{/if}
			<div class="flex flex-wrap gap-2">
				<Button type="button" size="sm" onclick={() => applyPaste('replace')}>Liste ersetzen</Button
				>
				<Button type="button" size="sm" variant="outline" onclick={() => applyPaste('append')}>
					Anhängen
				</Button>
				<Button type="button" size="sm" variant="ghost" onclick={() => (pasteOpen = false)}>
					Abbrechen
				</Button>
			</div>
		</div>
	{/if}

	{#each sections as section, s (section)}
		<div class="space-y-3 rounded-md border p-3">
			<div class="flex flex-wrap items-center gap-2">
				<Input
					bind:value={section.emoji}
					maxlength={16}
					class="w-16 text-center"
					placeholder="Emoji"
					aria-label="Emoji des Abschnitts"
				/>
				<Input
					bind:value={section.title}
					maxlength={100}
					class="min-w-40 flex-1 font-medium"
					placeholder="Überschrift, z. B. Achievements (optional)"
					aria-label="Überschrift des Abschnitts"
				/>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label="Abschnitt nach oben"
					disabled={s === 0}
					onclick={() => move(sections, s, -1)}><ArrowUp class="size-4" /></Button
				>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label="Abschnitt nach unten"
					disabled={s === sections.length - 1}
					onclick={() => move(sections, s, 1)}><ArrowDown class="size-4" /></Button
				>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label="Abschnitt löschen"
					onclick={() => sections.splice(s, 1)}><Trash2 class="size-4" /></Button
				>
			</div>

			<ul class="space-y-2">
				{#each section.items as item, i (item)}
					{@const key = `${s}:${i}`}
					<li class="space-y-1">
						<div class="flex flex-wrap items-center gap-2 sm:flex-nowrap">
							<div class="w-40 shrink-0">
								<SelectField
									label="Art der Änderung"
									value={item.kind}
									onchange={(v) => (item.kind = (v ?? 'added') as ChangeKind)}
									options={kindOptions}
								/>
							</div>
							<Input
								bind:value={item.text}
								maxlength={300}
								class="min-w-48 flex-1"
								placeholder="Was hat sich geändert?"
								aria-label="Text des Punkts"
							/>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onclick={() => (openDetails[key] = !(openDetails[key] || item.details.length))}
							>
								Unterpunkte{item.details.filter((d) => d.trim()).length
									? ` (${item.details.filter((d) => d.trim()).length})`
									: ''}
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label="Punkt nach oben"
								disabled={i === 0}
								onclick={() => move(section.items, i, -1)}><ArrowUp class="size-4" /></Button
							>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label="Punkt nach unten"
								disabled={i === section.items.length - 1}
								onclick={() => move(section.items, i, 1)}><ArrowDown class="size-4" /></Button
							>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label="Punkt löschen"
								onclick={() => section.items.splice(i, 1)}><Trash2 class="size-4" /></Button
							>
						</div>
						{#if openDetails[key] || item.details.length}
							<div class="sm:pl-42">
								<Textarea
									value={item.details.join('\n')}
									oninput={(e) => (item.details = e.currentTarget.value.split('\n'))}
									rows={Math.max(2, item.details.length)}
									class="w-full text-sm"
									placeholder={'Eine Zeile je Unterpunkt, z. B.\n→ Siehe PDF'}
									aria-label="Unterpunkte"
								/>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
			<Button
				type="button"
				variant="outline"
				size="sm"
				onclick={() => section.items.push(newItem(section.items.at(-1)?.kind ?? 'added'))}
			>
				<Plus class="size-4" /> Punkt
			</Button>
		</div>
	{/each}

	<Button type="button" variant="outline" onclick={addSection}>
		<ListPlus class="size-4" /> Abschnitt hinzufügen
	</Button>
	{#if error}<p class="text-sm text-destructive">{error}</p>{/if}
</div>

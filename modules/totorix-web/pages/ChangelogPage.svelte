<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Eye from '@lucide/svelte/icons/eye';
	import Send from '@lucide/svelte/icons/send';
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';
	import {
		ConfirmDialog,
		EmptyState,
		ErrorState,
		FormField,
		LoadingState,
		PageHeader
	} from '$lib/components/layout';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as FormatTabs from '$lib/components/ui/tabs';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { SelectField } from '$lib/components/ui/select-field';
	import { Switch } from '$lib/components/ui/switch';
	import { apiFetch } from '$lib/sdk/client';
	import {
		API,
		type Changelog,
		changelogInput,
		CHANGELOG_TYPE_LABELS,
		CHANGELOG_TYPES,
		type ChangelogFormat,
		type ChangelogType,
		type ChangeSection
	} from '../schemas';
	import ChangeListEditor from './ChangeListEditor.svelte';
	import ContentEditor from './ContentEditor.svelte';
	import DiscordPreview from './DiscordPreview.svelte';
	import {
		type DiscordPayload,
		errorText,
		fieldErrors,
		formatDate,
		formatDateTime,
		fromLocalInput,
		toLocalInput
	} from './helpers';
	import Tabs from './Tabs.svelte';

	let entries = $state<Changelog[]>([]);
	let loading = $state(true);
	let loadError = $state('');

	let open = $state(false);
	let editing = $state<Changelog | null>(null);
	let saving = $state(false);
	let deleteOpen = $state(false);
	let errors = $state<Record<string, string>>({});
	let version = $state('');
	let title = $state('');
	let type = $state<string | null>('feature');
	let releasedAt = $state('');
	let published = $state(false);
	let contentHtml = $state('');
	let format = $state<ChangelogFormat>('list');
	let sections = $state<ChangeSection[]>([]);
	let preview = $state<DiscordPayload | null>(null);
	let previewing = $state(false);

	/** Discord: webhook configured? (null = unknown/loading) */
	let discordReady = $state<boolean | null>(null);
	let sending = $state(false);
	let resendOpen = $state(false);

	const current = () =>
		JSON.stringify([
			version,
			title,
			type,
			releasedAt,
			published,
			format,
			contentHtml,
			cleanSections()
		]);

	/** Detail lines are edited as raw lines; empty ones go away before validating or sending */
	const cleanSections = (): ChangeSection[] =>
		sections.map((section) => ({
			...section,
			items: section.items.map((item) => ({
				...item,
				details: item.details.map((d) => d.trim()).filter(Boolean)
			}))
		}));

	const formValues = () => ({
		version,
		title,
		type,
		published,
		format,
		contentHtml: format === 'text' ? contentHtml : '',
		sections: format === 'list' ? cleanSections() : [],
		releasedAt: fromLocalInput(releasedAt)
	});

	/** Issue paths like sections.0.items.1.text become „Abschnitt 1, Punkt 2: …“ */
	function issueText(path: PropertyKey[], message: string): string {
		if (path[0] !== 'sections' || typeof path[1] !== 'number') return message;
		const where = [`Abschnitt ${path[1] + 1}`];
		if (path[2] === 'items' && typeof path[3] === 'number') where.push(`Punkt ${path[3] + 1}`);
		return `${where.join(', ')}: ${message}`;
	}
	let snapshot = $state('');
	/** Discord gets the saved state: unsaved changes must be saved first */
	const dirty = $derived(open && current() !== snapshot);

	async function load() {
		loading = true;
		loadError = '';
		try {
			entries = await apiFetch<Changelog[]>(`${API}/changelogs`);
		} catch (e) {
			loadError = errorText(e, 'Changelog konnte nicht geladen werden');
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		void load();
		apiFetch<{ configured: boolean }>(`${API}/discord`)
			.then((r) => (discordReady = r.configured))
			.catch(() => (discordReady = false));
	});

	function edit(entry: Changelog | null) {
		editing = entry;
		version = entry?.version ?? '';
		title = entry?.title ?? '';
		type = entry?.type ?? 'feature';
		releasedAt = toLocalInput(entry?.releasedAt ?? new Date().toISOString());
		published = entry?.published ?? false;
		contentHtml = entry?.contentHtml ?? '';
		// New entries start as list; existing ones keep their format
		format = entry?.format ?? 'list';
		sections = $state.snapshot(entry?.sections ?? []) as ChangeSection[];
		if (!entry && !sections.length) {
			sections = [{ emoji: '', title: '', items: [{ kind: 'added', text: '', details: [] }] }];
		}
		preview = null;
		errors = {};
		snapshot = current();
		open = true;
	}

	async function sendToDiscord(mode: 'new' | 'update') {
		if (!editing) return;
		sending = true;
		try {
			const result = await apiFetch<{ sentAt: string; images: number }>(
				`${API}/changelogs/${editing.id}/discord`,
				{ method: 'POST', body: JSON.stringify({ mode }) }
			);
			editing = { ...editing, discordSentAt: result.sentAt };
			toast.success(mode === 'update' ? 'Discord-Nachricht aktualisiert' : 'An Discord gesendet');
			await load();
		} catch (e) {
			toast.error(errorText(e, 'Senden an Discord fehlgeschlagen'));
		} finally {
			sending = false;
		}
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const parsed = changelogInput.safeParse(formValues());
		if (!parsed.success) {
			errors = Object.fromEntries(
				parsed.error.issues.map((i) => [String(i.path[0] ?? ''), issueText(i.path, i.message)])
			);
			return;
		}
		saving = true;
		try {
			await apiFetch(editing ? `${API}/changelogs/${editing.id}` : `${API}/changelogs`, {
				method: editing ? 'PUT' : 'POST',
				body: JSON.stringify(parsed.data)
			});
			toast.success('Eintrag gespeichert');
			open = false;
			await load();
			if (editing?.discordSentAt && discordReady) {
				toast.info('Die Discord-Nachricht zeigt noch den alten Stand', {
					description: 'Im Eintrag „Nachricht aktualisieren“ wählen.'
				});
			}
		} catch (e) {
			errors = fieldErrors(e);
			toast.error(errorText(e, 'Speichern fehlgeschlagen'));
		} finally {
			saving = false;
		}
	}

	async function showPreview() {
		const parsed = changelogInput.safeParse(formValues());
		if (!parsed.success) {
			errors = Object.fromEntries(
				parsed.error.issues.map((i) => [String(i.path[0] ?? ''), issueText(i.path, i.message)])
			);
			toast.error('Für die Vorschau zuerst die markierten Felder ausfüllen');
			return;
		}
		previewing = true;
		try {
			preview = await apiFetch<DiscordPayload>(`${API}/changelogs/discord-preview`, {
				method: 'POST',
				body: JSON.stringify(parsed.data)
			});
		} catch (e) {
			toast.error(errorText(e, 'Vorschau fehlgeschlagen'));
		} finally {
			previewing = false;
		}
	}

	async function remove() {
		if (!editing) return;
		try {
			await apiFetch(`${API}/changelogs/${editing.id}`, { method: 'DELETE' });
			toast.success('Eintrag gelöscht');
			open = false;
			await load();
		} catch (e) {
			toast.error(errorText(e, 'Löschen fehlgeschlagen'));
		}
	}
</script>

<div class="space-y-6">
	<PageHeader title="Website & Store" description="Changelog des Totorix-Stores (/changelog).">
		{#snippet actions()}
			<Button onclick={() => edit(null)}><Plus class="size-4" /> Neuer Eintrag</Button>
		{/snippet}
	</PageHeader>
	<Tabs />

	{#if loading}
		<LoadingState label="Changelog" />
	{:else if loadError}
		<ErrorState message={loadError} onretry={load} />
	{:else if entries.length === 0}
		<EmptyState title="Noch keine Einträge" />
	{:else}
		<Card.Root>
			<ul class="divide-y">
				{#each entries as entry (entry.id)}
					<li>
						<button
							type="button"
							class="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-muted/50"
							onclick={() => edit(entry)}
						>
							<span class="w-14 font-mono text-sm">{entry.version}</span>
							<span class="min-w-0 flex-1 truncate font-medium">{entry.title}</span>
							<Badge variant="outline">{CHANGELOG_TYPE_LABELS[entry.type]}</Badge>
							{#if !entry.published}<Badge variant="secondary">Entwurf</Badge>{/if}
							{#if entry.discordSentAt}<Badge variant="outline">Discord</Badge>{/if}
							<span class="text-sm text-muted-foreground">{formatDate(entry.releasedAt)}</span>
						</button>
					</li>
				{/each}
			</ul>
		</Card.Root>
	{/if}
</div>

<Dialog.Root bind:open>
	<Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
		<Dialog.Header>
			<Dialog.Title>{editing ? 'Eintrag bearbeiten' : 'Neuer Eintrag'}</Dialog.Title>
		</Dialog.Header>
		<form class="space-y-4" onsubmit={save} novalidate>
			<div class="grid gap-4 sm:grid-cols-[8rem_1fr]">
				<FormField label="Version" id="cl-version" required error={errors.version}>
					<Input id="cl-version" bind:value={version} maxlength={30} class="font-mono" />
				</FormField>
				<FormField label="Titel" id="cl-title" required error={errors.title}>
					<Input id="cl-title" bind:value={title} maxlength={150} />
				</FormField>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<FormField label="Art" id="cl-type" error={errors.type}>
					<SelectField
						id="cl-type"
						label="Art"
						bind:value={type}
						options={CHANGELOG_TYPES.map((t) => ({
							value: t,
							label: CHANGELOG_TYPE_LABELS[t as ChangelogType]
						}))}
					/>
				</FormField>
				<FormField label="Veröffentlicht am" id="cl-date" error={errors.releasedAt}>
					<Input id="cl-date" type="datetime-local" bind:value={releasedAt} />
				</FormField>
			</div>
			<div class="space-y-2">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<Label>Inhalt</Label>
					<FormatTabs.Root
						value={format}
						onValueChange={(v) => {
							format = v === 'text' ? 'text' : 'list';
							preview = null;
						}}
					>
						<FormatTabs.List>
							<FormatTabs.Trigger value="list">Liste der Änderungen</FormatTabs.Trigger>
							<FormatTabs.Trigger value="text">Freier Text</FormatTabs.Trigger>
						</FormatTabs.List>
					</FormatTabs.Root>
				</div>
				{#if format === 'list'}
					<ChangeListEditor bind:sections error={errors.sections} />
				{:else}
					<FormField label="Text" id="cl-content" error={errors.contentHtml}>
						<ContentEditor
							id="cl-content"
							label="Text des Eintrags"
							bind:value={contentHtml}
							ownerType="changelog"
							ownerId={editing?.id ?? null}
							minHeight="14rem"
						/>
					</FormField>
				{/if}
			</div>
			<div class="space-y-2">
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={previewing}
					onclick={showPreview}
				>
					<Eye class="size-4" />
					{previewing ? 'Lädt …' : preview ? 'Vorschau aktualisieren' : 'Discord-Vorschau'}
				</Button>
				{#if preview}
					<DiscordPreview payload={preview} />
				{/if}
			</div>
			<div class="flex items-center gap-2">
				<Switch id="cl-published" bind:checked={published} />
				<Label for="cl-published">Veröffentlicht</Label>
			</div>
			{#if editing}
				<div class="space-y-2 rounded-md border p-3">
					<div class="flex flex-wrap items-center gap-2">
						<span class="font-medium">Discord</span>
						<span class="text-sm text-muted-foreground">
							{editing.discordSentAt
								? `Zuletzt gesendet am ${formatDateTime(editing.discordSentAt)}`
								: 'Noch nicht gesendet'}
						</span>
						<div class="flex flex-wrap gap-2 sm:ml-auto">
							{#if editing.discordSentAt}
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={sending || dirty || !discordReady || !editing.published}
									onclick={() => sendToDiscord('update')}
								>
									<RefreshCw class="size-4" /> Nachricht aktualisieren
								</Button>
							{/if}
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={sending || dirty || !discordReady || !editing.published}
								onclick={() =>
									editing?.discordSentAt ? (resendOpen = true) : sendToDiscord('new')}
							>
								<Send class="size-4" />
								{sending ? 'Sendet …' : editing.discordSentAt ? 'Neu senden' : 'An Discord senden'}
							</Button>
						</div>
					</div>
					{#if discordReady === false}
						<p class="text-sm text-muted-foreground">
							Kein Webhook eingetragen: Administration → Einstellungen → Module → Website &amp;
							Store.
						</p>
					{:else if !editing.published}
						<p class="text-sm text-muted-foreground">
							Nur veröffentlichte Einträge können gesendet werden.
						</p>
					{:else if dirty}
						<p class="text-sm text-muted-foreground">
							Gesendet wird der gespeicherte Stand: Änderungen zuerst speichern.
						</p>
					{/if}
				</div>
			{/if}
			<Dialog.Footer class="gap-2">
				{#if editing}
					<Button
						type="button"
						variant="outline"
						class="sm:mr-auto"
						onclick={() => (deleteOpen = true)}>Löschen</Button
					>
				{/if}
				<Button type="button" variant="outline" onclick={() => (open = false)}>Abbrechen</Button>
				<Button type="submit" disabled={saving}>{saving ? 'Speichert …' : 'Speichern'}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<ConfirmDialog
	bind:open={deleteOpen}
	title="Eintrag löschen?"
	description="Der Changelog-Eintrag und seine Bilder werden endgültig gelöscht."
	confirmLabel="Löschen"
	destructive
	onconfirm={remove}
/>

<ConfirmDialog
	bind:open={resendOpen}
	title="Neue Discord-Nachricht senden?"
	description="Der Eintrag wurde schon gesendet. Eine neue Nachricht erscheint zusätzlich (mit Rollen-Ping, falls eingestellt). Um nur den Text zu korrigieren, „Nachricht aktualisieren“ wählen."
	confirmLabel="Neu senden"
	onconfirm={() => sendToDiscord('new')}
/>

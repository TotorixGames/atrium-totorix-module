<script lang="ts">
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import Plus from '@lucide/svelte/icons/plus';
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
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Switch } from '$lib/components/ui/switch';
	import { Textarea } from '$lib/components/ui/textarea';
	import { apiFetch } from '$lib/sdk/client';
	import { API, type Feature, featureInput, type ImageInfo } from '../schemas';
	import ContentEditor from './ContentEditor.svelte';
	import { errorText, fieldErrors, imageSrc, uploadImage } from './helpers';
	import Tabs from './Tabs.svelte';

	let features = $state<Feature[]>([]);
	let loading = $state(true);
	let loadError = $state('');

	let open = $state(false);
	let editing = $state<Feature | null>(null);
	let saving = $state(false);
	let deleteOpen = $state(false);
	let errors = $state<Record<string, string>>({});
	let title = $state('');
	let carouselText = $state('');
	let detailHtml = $state('');
	let sort = $state(0);
	let published = $state(false);
	let image = $state<ImageInfo | null>(null);
	let uploading = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);

	async function load() {
		loading = true;
		loadError = '';
		try {
			features = await apiFetch<Feature[]>(`${API}/features`);
		} catch (e) {
			loadError = errorText(e, 'Features konnten nicht geladen werden');
		} finally {
			loading = false;
		}
	}

	onMount(load);

	function edit(feature: Feature | null) {
		editing = feature;
		title = feature?.title ?? '';
		carouselText = feature?.carouselText ?? '';
		detailHtml = feature?.detailHtml ?? '';
		sort = feature?.sort ?? (features.at(-1)?.sort ?? 0) + 10;
		published = feature?.published ?? false;
		image = feature?.image ?? null;
		errors = {};
		open = true;
	}

	async function pickImage(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		uploading = true;
		try {
			image = await uploadImage(file, 'feature', editing?.id ?? null);
		} catch (e) {
			toast.error(errorText(e, 'Bild konnte nicht hochgeladen werden'));
		} finally {
			uploading = false;
			if (fileInput) fileInput.value = '';
		}
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const parsed = featureInput.safeParse({
			title,
			carouselText,
			detailHtml,
			sort: Number(sort),
			published,
			imageId: image?.id ?? null
		});
		if (!parsed.success) {
			errors = Object.fromEntries(
				parsed.error.issues.map((i) => [String(i.path[0] ?? ''), i.message])
			);
			return;
		}
		saving = true;
		try {
			await apiFetch(editing ? `${API}/features/${editing.id}` : `${API}/features`, {
				method: editing ? 'PUT' : 'POST',
				body: JSON.stringify(parsed.data)
			});
			toast.success('Feature gespeichert');
			open = false;
			await load();
		} catch (e) {
			errors = fieldErrors(e);
			toast.error(errorText(e, 'Speichern fehlgeschlagen'));
		} finally {
			saving = false;
		}
	}

	async function remove() {
		if (!editing) return;
		try {
			await apiFetch(`${API}/features/${editing.id}`, { method: 'DELETE' });
			toast.success('Feature gelöscht');
			open = false;
			await load();
		} catch (e) {
			toast.error(errorText(e, 'Löschen fehlgeschlagen'));
		}
	}
</script>

<div class="space-y-6">
	<PageHeader
		title="Website & Store"
		description="Gameplay-Features auf der Startseite des Stores. Änderungen erscheinen mit dem nächsten Deploy des Stores."
	>
		{#snippet actions()}
			<Button onclick={() => edit(null)}><Plus class="size-4" /> Neues Feature</Button>
		{/snippet}
	</PageHeader>
	<Tabs />

	{#if loading}
		<LoadingState label="Features" />
	{:else if loadError}
		<ErrorState message={loadError} onretry={load} />
	{:else if features.length === 0}
		<EmptyState title="Noch keine Features" />
	{:else}
		<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
			{#each features as feature (feature.id)}
				<button type="button" class="group text-left" onclick={() => edit(feature)}>
					<Card.Root class="h-full overflow-hidden transition-colors group-hover:border-primary/50">
						{#if feature.image}
							<img
								src={imageSrc(feature.image.id, 'card')}
								alt=""
								class="aspect-video w-full object-cover"
								loading="lazy"
							/>
						{/if}
						<Card.Content class="space-y-2 p-4">
							<div class="flex items-center gap-2 text-xs text-muted-foreground">
								<span class="font-mono">#{feature.sort}</span>
								{#if !feature.published}<Badge variant="secondary">Entwurf</Badge>{/if}
							</div>
							<p class="font-semibold">{feature.title}</p>
							<p class="text-sm text-muted-foreground">{feature.carouselText}</p>
						</Card.Content>
					</Card.Root>
				</button>
			{/each}
		</div>
	{/if}
</div>

<Dialog.Root bind:open>
	<Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
		<Dialog.Header>
			<Dialog.Title>{editing ? 'Feature bearbeiten' : 'Neues Feature'}</Dialog.Title>
		</Dialog.Header>
		<form class="space-y-4" onsubmit={save} novalidate>
			<div class="grid gap-4 sm:grid-cols-[1fr_8rem]">
				<FormField label="Titel" id="ft-title" required error={errors.title}>
					<Input id="ft-title" bind:value={title} maxlength={150} />
				</FormField>
				<FormField label="Reihenfolge" id="ft-sort" error={errors.sort} hint="Aufsteigend">
					<Input id="ft-sort" type="number" step="10" bind:value={sort} />
				</FormField>
			</div>
			<FormField
				label="Kurztext"
				id="ft-text"
				required
				error={errors.carouselText}
				hint="Auf der Karte, höchstens 200 Zeichen"
			>
				<Textarea id="ft-text" bind:value={carouselText} maxlength={200} rows={2} />
			</FormField>
			<div class="space-y-2">
				<p class="text-sm font-medium">
					Bild <span class="text-muted-foreground">(ideal 16:9)</span>
				</p>
				{#if image}
					<img src={imageSrc(image.id, 'card')} alt="" class="max-h-48 rounded-md" />
				{/if}
				<input
					bind:this={fileInput}
					type="file"
					accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
					class="hidden"
					onchange={pickImage}
				/>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={uploading}
					onclick={() => fileInput?.click()}
				>
					<ImagePlus class="size-4" />
					{uploading ? 'Lädt hoch …' : image ? 'Ersetzen' : 'Hochladen'}
				</Button>
			</div>
			<FormField label="Details" id="ft-detail" error={errors.detailHtml} hint="Im Detail-Dialog">
				<ContentEditor
					id="ft-detail"
					label="Details des Features"
					bind:value={detailHtml}
					ownerType="feature"
					ownerId={editing?.id ?? null}
					minHeight="10rem"
				/>
			</FormField>
			<div class="flex items-center gap-2">
				<Switch id="ft-published" bind:checked={published} />
				<Label for="ft-published">Veröffentlicht</Label>
			</div>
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
	title="Feature löschen?"
	description="Das Feature und sein Bild werden endgültig gelöscht."
	confirmLabel="Löschen"
	destructive
	onconfirm={remove}
/>

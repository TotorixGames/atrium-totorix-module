<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ImagePlus from '@lucide/svelte/icons/image-plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import {
		ConfirmDialog,
		ErrorState,
		FormField,
		LoadingState,
		PageHeader
	} from '$lib/components/layout';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Switch } from '$lib/components/ui/switch';
	import { Textarea } from '$lib/components/ui/textarea';
	import { apiFetch } from '$lib/sdk/client';
	import { slugify } from '$lib/sdk/slug';
	import type { ModulePageProps } from '$lib/sdk/types/module-ui';
	import { API, BASE, type ImageInfo, type Post, postInput } from '../schemas';
	import ContentEditor from './ContentEditor.svelte';
	import {
		errorText,
		fieldErrors,
		fromLocalInput,
		imageSrc,
		toLocalInput,
		uploadImage
	} from './helpers';

	let { params }: ModulePageProps = $props();
	const isNew = $derived(params.id === 'new');
	let postId = $state<string | null>(null);

	let loading = $state(true);
	let loadError = $state('');
	let saving = $state(false);
	let deleteOpen = $state(false);
	let errors = $state<Record<string, string>>({});

	let title = $state('');
	let slug = $state('');
	let slugTouched = $state(false);
	let excerpt = $state('');
	let author = $state('');
	let date = $state(toLocalInput(new Date().toISOString()));
	let published = $state(false);
	let contentHtml = $state('');
	let cover = $state<ImageInfo | null>(null);
	let coverUploading = $state(false);
	let coverInput = $state<HTMLInputElement | null>(null);

	function fill(post: Post) {
		postId = post.id;
		title = post.title;
		slug = post.slug;
		slugTouched = true;
		excerpt = post.excerpt;
		author = post.author;
		date = toLocalInput(post.date);
		published = post.published;
		contentHtml = post.contentHtml;
		cover = post.cover;
	}

	async function load() {
		loading = true;
		loadError = '';
		try {
			if (!isNew) {
				const data = await apiFetch<{ post: Post }>(`${API}/posts/${params.id}`);
				fill(data.post);
			}
		} catch (e) {
			loadError = errorText(e, 'Beitrag konnte nicht geladen werden');
		} finally {
			loading = false;
		}
	}

	onMount(load);

	$effect(() => {
		if (!slugTouched) slug = slugify(title).slice(0, 80);
	});

	async function pickCover(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		coverUploading = true;
		try {
			cover = await uploadImage(file, 'post', postId);
		} catch (e) {
			toast.error(errorText(e, 'Bild konnte nicht hochgeladen werden'));
		} finally {
			coverUploading = false;
			if (coverInput) coverInput.value = '';
		}
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const parsed = postInput.safeParse({
			title,
			slug,
			excerpt,
			author,
			published,
			contentHtml,
			coverImageId: cover?.id ?? null,
			date: fromLocalInput(date)
		});
		if (!parsed.success) {
			errors = Object.fromEntries(
				parsed.error.issues.map((i) => [String(i.path[0] ?? ''), i.message])
			);
			return;
		}
		errors = {};
		saving = true;
		try {
			const post = await apiFetch<Post>(postId ? `${API}/posts/${postId}` : `${API}/posts`, {
				method: postId ? 'PUT' : 'POST',
				body: JSON.stringify(parsed.data)
			});
			toast.success('Beitrag gespeichert');
			if (!postId) await goto(`${BASE}/posts/${post.id}`, { replaceState: true });
			fill(post);
		} catch (e) {
			errors = fieldErrors(e);
			toast.error(errorText(e, 'Speichern fehlgeschlagen'));
		} finally {
			saving = false;
		}
	}

	async function remove() {
		if (!postId) return;
		try {
			await apiFetch(`${API}/posts/${postId}`, { method: 'DELETE' });
			toast.success('Beitrag gelöscht');
			await goto(BASE);
		} catch (e) {
			toast.error(errorText(e, 'Löschen fehlgeschlagen'));
		}
	}
</script>

<div class="space-y-6">
	<Button variant="ghost" size="sm" href={BASE}><ArrowLeft class="size-4" /> Alle Beiträge</Button>
	<PageHeader title={isNew && !postId ? 'Neuer Beitrag' : title || 'Beitrag'}>
		{#snippet actions()}
			{#if postId}
				<Button variant="outline" onclick={() => (deleteOpen = true)}>
					<Trash2 class="size-4" /> Löschen
				</Button>
			{/if}
		{/snippet}
	</PageHeader>

	{#if loading}
		<LoadingState label="Beitrag" />
	{:else if loadError}
		<ErrorState message={loadError} onretry={load} />
	{:else}
		<form class="grid gap-6 lg:grid-cols-[1fr_20rem]" onsubmit={save} novalidate>
			<div class="space-y-4">
				<FormField label="Titel" id="post-title" required error={errors.title}>
					<Input id="post-title" bind:value={title} maxlength={150} />
				</FormField>
				<FormField
					label="Kurzname (Slug)"
					id="post-slug"
					required
					error={errors.slug}
					hint="Adresse: /blog/{slug || '…'}"
				>
					<Input
						id="post-slug"
						bind:value={slug}
						maxlength={80}
						class="font-mono"
						oninput={() => (slugTouched = true)}
					/>
				</FormField>
				<FormField
					label="Teaser"
					id="post-excerpt"
					error={errors.excerpt}
					hint="Kurztext für die Übersichtskarten"
				>
					<Textarea id="post-excerpt" bind:value={excerpt} maxlength={500} rows={3} />
				</FormField>
				<FormField label="Text" id="post-content" error={errors.contentHtml}>
					<ContentEditor
						id="post-content"
						label="Text des Beitrags"
						bind:value={contentHtml}
						ownerType="post"
						ownerId={postId}
						invalid={!!errors.contentHtml}
					/>
				</FormField>
			</div>

			<div class="space-y-4">
				<Card.Root>
					<Card.Content class="space-y-4 p-4">
						<div class="flex items-center gap-2">
							<Switch id="post-published" bind:checked={published} />
							<Label for="post-published">Veröffentlicht</Label>
						</div>
						<FormField
							label="Datum"
							id="post-date"
							error={errors.date}
							hint="Anzeige und Sortierung im Blog"
						>
							<Input id="post-date" type="datetime-local" bind:value={date} />
						</FormField>
						<FormField label="Autor" id="post-author" error={errors.author}>
							<Input id="post-author" bind:value={author} maxlength={60} />
						</FormField>
						<Button type="submit" class="w-full" disabled={saving}>
							{saving ? 'Speichert …' : 'Speichern'}
						</Button>
					</Card.Content>
				</Card.Root>
				<Card.Root>
					<Card.Content class="space-y-3 p-4">
						<p class="text-sm font-medium">Titelbild</p>
						{#if cover}
							<img src={imageSrc(cover.id, 'card')} alt="" class="w-full rounded-md" />
						{/if}
						<input
							bind:this={coverInput}
							type="file"
							accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
							class="hidden"
							onchange={pickCover}
						/>
						<div class="flex gap-2">
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={coverUploading}
								onclick={() => coverInput?.click()}
							>
								<ImagePlus class="size-4" />
								{coverUploading ? 'Lädt hoch …' : cover ? 'Ersetzen' : 'Hochladen'}
							</Button>
							{#if cover}
								<Button type="button" variant="ghost" size="sm" onclick={() => (cover = null)}>
									Entfernen
								</Button>
							{/if}
						</div>
						<p class="text-xs text-muted-foreground">Wird beim Speichern übernommen.</p>
					</Card.Content>
				</Card.Root>
			</div>
		</form>
	{/if}
</div>

<ConfirmDialog
	bind:open={deleteOpen}
	title="Beitrag löschen?"
	description="Der Beitrag und seine Bilder werden endgültig gelöscht."
	confirmLabel="Löschen"
	destructive
	onconfirm={remove}
/>

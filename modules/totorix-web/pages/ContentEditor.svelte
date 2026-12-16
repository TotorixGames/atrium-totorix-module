<!--
	Text of a post, changelog entry or feature: rich text editor with images, or plain HTML for content the editor
	cannot show (tables, code blocks from the old Pocketbase texts). The server cleans both the same way.
-->
<script lang="ts">
	import { RichTextEditor } from '$lib/components/ui/rich-text-editor';
	import { Textarea } from '$lib/components/ui/textarea';
	import type { ImageOwnerType } from '../schemas';
	import { imageSrc, uploadImage } from './helpers';

	let {
		value = $bindable(''),
		label,
		id,
		ownerType,
		ownerId,
		invalid = false,
		minHeight = '18rem'
	}: {
		value: string;
		label: string;
		id: string;
		ownerType: ImageOwnerType;
		ownerId: string | null;
		invalid?: boolean;
		minHeight?: string;
	} = $props();

	/** Tables and code blocks get lost in the editor: start such texts in HTML mode */
	const startInHtml = /<(table|pre)\b/i.test(value);
	let html = $state(startInHtml);

	/**
	 * The editor's image extension only reads `<img>` with `src` – stored texts have only `data-image-id`, the images
	 * would silently vanish (and be deleted on save). Add a display `src`; the server drops it again on save.
	 */
	const withSrc = (text: string) =>
		text.replace(
			/<img\b(?![^>]*\bsrc=)([^>]*\bdata-image-id="([0-9a-f-]{36})")/gi,
			(_m, rest, id) => `<img src="${imageSrc(id)}"${rest}`
		);
	if (!startInHtml) value = withSrc(value);

	function toggle() {
		if (html) value = withSrc(value);
		html = !html;
	}

	async function upload(file: File) {
		const image = await uploadImage(file, ownerType, ownerId);
		return { id: image.id, src: imageSrc(image.id), alt: image.alt ?? undefined };
	}
</script>

<div class="space-y-2">
	<div class="flex items-center justify-end gap-2 text-xs">
		<button
			type="button"
			class="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
			onclick={toggle}
		>
			{html ? 'Zum Editor' : 'HTML bearbeiten'}
		</button>
	</div>
	{#if html}
		<Textarea
			{id}
			bind:value
			aria-label={label}
			aria-invalid={invalid}
			class="min-h-72 font-mono text-xs"
			spellcheck={false}
		/>
		<p class="text-xs text-muted-foreground">
			Erlaubt: Absätze, Überschriften (h2–h4), Listen, Links, Tabellen, Code und Bilder als
			<code>&lt;img data-image-id="…"&gt;</code>. Alles andere entfernt der Server beim Speichern.
			Im Editor gehen Tabellen und Code-Blöcke verloren.
		</p>
	{:else}
		<RichTextEditor
			{id}
			{label}
			{invalid}
			{minHeight}
			bind:value
			uploadImage={upload}
			imageSrc={(imageId) => imageSrc(imageId)}
		/>
	{/if}
</div>

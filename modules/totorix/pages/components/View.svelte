<script lang="ts" generics="T">
	// Lädt `api` (+ aktuelle URL-Query) und rendert `children(data)`; lädt neu, wenn sich die URL ändert.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { ErrorState, LoadingState } from '$lib/components/layout';
	import { load } from '../api';

	// query = false: aktuelle URL-Query nicht mitschicken (z. B. Kopf einer Seite, deren Reiter blättern).
	let {
		api,
		query = true,
		children
	}: { api: string; query?: boolean; children: Snippet<[T]> } = $props();
	const path = () => api + (query ? page.url.search : '');

	let data = $state<T | null>(null);
	let error = $state<{ message: string; setup: boolean } | null>(null);
	let busy = $state(false);
	let seq = 0;
	let shown = '';

	async function run(path: string) {
		const n = ++seq;
		busy = true;
		try {
			const d = await load<T>(path);
			if (n === seq) {
				data = d;
				error = null;
			}
		} catch (e) {
			const err = e as { message?: string; code?: string };
			if (n === seq)
				error = { message: err.message ?? String(e), setup: err.code === 'unavailable' };
		} finally {
			if (n === seq) busy = false;
		}
	}

	$effect(() => {
		// Anderes Objekt (z. B. anderer Spieler) → alte Daten nicht stehen lassen; nur Query geändert → weiter zeigen.
		if (api !== shown) {
			data = null;
			shown = api;
		}
		run(path());
	});
</script>

{#if error}
	<ErrorState message={error.message} onretry={() => run(path())} {busy}>
		{#snippet details()}
			{#if error?.setup}<a class="link" href="/admin/settings/modules"
					>Zu den Moduleinstellungen →</a
				>{/if}
		{/snippet}
	</ErrorState>
{:else if data === null}
	<LoadingState rows={6} />
{:else}
	<div class="transition-opacity {busy ? 'opacity-60' : ''}">{@render children(data)}</div>
{/if}

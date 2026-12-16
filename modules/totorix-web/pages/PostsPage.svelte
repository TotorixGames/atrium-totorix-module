<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { onMount } from 'svelte';
	import { EmptyState, ErrorState, LoadingState, PageHeader } from '$lib/components/layout';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { apiFetch } from '$lib/sdk/client';
	import { API, BASE, type Post } from '../schemas';
	import { errorText, formatDate, imageSrc } from './helpers';
	import Tabs from './Tabs.svelte';

	let posts = $state<Post[]>([]);
	let loading = $state(true);
	let error = $state('');

	async function load() {
		loading = true;
		error = '';
		try {
			posts = await apiFetch<Post[]>(`${API}/posts`);
		} catch (e) {
			error = errorText(e, 'Beiträge konnten nicht geladen werden');
		} finally {
			loading = false;
		}
	}

	onMount(load);
</script>

<div class="space-y-6">
	<PageHeader title="Website & Store" description="Blog des Totorix-Stores (/blog).">
		{#snippet actions()}
			<Button href={`${BASE}/posts/new`}><Plus class="size-4" /> Neuer Beitrag</Button>
		{/snippet}
	</PageHeader>
	<Tabs />

	{#if loading}
		<LoadingState label="Beiträge" />
	{:else if error}
		<ErrorState message={error} onretry={load} />
	{:else if posts.length === 0}
		<EmptyState title="Noch keine Beiträge" description="Lege den ersten Blog-Beitrag an." />
	{:else}
		<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
			{#each posts as post (post.id)}
				<a href={`${BASE}/posts/${post.id}`} class="group block">
					<Card.Root class="h-full overflow-hidden transition-colors group-hover:border-primary/50">
						{#if post.cover}
							<img
								src={imageSrc(post.cover.id, 'card')}
								alt=""
								class="aspect-video w-full object-cover"
								loading="lazy"
							/>
						{:else}
							<div class="aspect-video w-full bg-muted"></div>
						{/if}
						<Card.Content class="space-y-2 p-4">
							<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
								<Badge variant={post.published ? 'default' : 'secondary'}>
									{post.published ? 'Veröffentlicht' : 'Entwurf'}
								</Badge>
								<span>{formatDate(post.date)}</span>
								{#if post.author}<span>· {post.author}</span>{/if}
							</div>
							<p class="font-semibold">{post.title}</p>
							{#if post.excerpt}
								<p class="line-clamp-2 text-sm text-muted-foreground">{post.excerpt}</p>
							{/if}
							<p class="font-mono text-xs text-muted-foreground">/blog/{post.slug}</p>
						</Card.Content>
					</Card.Root>
				</a>
			{/each}
		</div>
	{/if}
</div>

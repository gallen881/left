<script lang="ts">
	// What a page is called from outside: in the browser's tab, and on the card a chat or a social site shows for a link to it.
	import { page } from '$app/state';
	import { CARD, type Site } from './site';

	let { title, description }: { /** Left out on the front page, which goes by the name of the site */ title?: string; description?: string } = $props();

	const site = $derived<Site>(page.data.site);
	const about = $derived(description || site.description);
	const picture = $derived(site.card ?? site.photo);
</script>

<svelte:head>
	<title>{title ? `${title}・` : ''}{site.title}</title>
	<meta name="description" content={about} />
	<meta property="og:type" content={title ? 'article' : 'website'} />
	<meta property="og:site_name" content={site.title} />
	<meta property="og:title" content={title || site.title} />
	<meta property="og:description" content={about} />
	<meta property="og:url" content={page.url.origin + page.url.pathname} />
	{#if picture}
		<!-- Chats want whole addresses here -->
		<meta property="og:image" content={page.url.origin + picture} />
		<meta property="og:image:width" content={String(CARD.width)} />
		<meta property="og:image:height" content={String(CARD.height)} />
		<meta name="twitter:card" content="summary_large_image" />
	{/if}
</svelte:head>

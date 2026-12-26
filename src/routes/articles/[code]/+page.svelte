<script lang="ts">
	import '#lib/assets/article-hand/article-hand.css';
	import Reading from '#lib/Reading.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.title}・書桌</title>
</svelte:head>

<Reading byline={data.date} title={data.title} isDemo={data.isDemo} accent={data.accent} edit={data.edit} articleHand>
	<article class="prose article-hand">{@html data.html}</article>
</Reading>

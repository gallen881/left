<script lang="ts">
	import '#lib/assets/article-hand/article-hand.css';
	import Meta from '#lib/Meta.svelte';
	import Reading from '#lib/Reading.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Meta title={data.title} description={data.summary} />

<Reading byline={data.date} title={data.title} isDemo={data.isDemo} accent={data.accent} edit={data.edit} articleHand>
	<article class="prose article-hand">{@html data.html}</article>
</Reading>

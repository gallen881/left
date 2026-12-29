<script lang="ts">
	import '#lib/assets/article-hand/article-hand.css';
	import Meta from '#lib/Meta.svelte';
	import Reading from '#lib/Reading.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Meta title={data.excerpt} description={data.summary} />

<Reading byline={data.date} title="隨筆：{data.excerpt}" isDemo={data.isDemo} edit={data.edit} note={data.paper ?? '#f3e3a1'}>
	<div class="article-hand">{@html data.html}</div>
</Reading>

<script lang="ts">
	import Reading from '#lib/Reading.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.excerpt}・書桌</title>
</svelte:head>

<Reading byline={data.date} title="隨筆：{data.excerpt}" isDemo={data.isDemo} edit={data.edit} note={data.paper ?? '#f3e3a1'}>
	{@html data.html}
</Reading>

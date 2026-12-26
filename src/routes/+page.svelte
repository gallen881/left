<script lang="ts">
	import DeskPage from '#lib/desk/DeskPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>書桌</title>
	<meta name="description" content="一張書桌：書是文章，相簿是相簿，便利貼是隨筆，上方的布告欄是留言板。" />
</svelte:head>

<DeskPage desk={data.desk} initialView="desk" />

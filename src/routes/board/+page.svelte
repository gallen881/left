<script lang="ts">
	import DeskPage from '#lib/desk/DeskPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>布告欄・書桌</title>
</svelte:head>

<DeskPage desk={data.desk} initialView="board" />

<script lang="ts">
	import Meta from '#lib/Meta.svelte';
	import DeskPage from '#lib/desk/DeskPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Meta />

<DeskPage desk={data.desk} initialView="desk" />

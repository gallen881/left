<script lang="ts">
	import Meta from '#lib/Meta.svelte';
	import DeskPage from '#lib/desk/DeskPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Meta title="布告欄" />

<DeskPage desk={data.desk} initialView="board" />

<script lang="ts">
	import Desk from './Desk.svelte';
	import type { Desk as DeskData } from './types';

	let { desk, initialView }: { desk: DeskData | null; initialView: 'desk' | 'board' } = $props();
</script>

<svelte:head>
	{#if !desk}<meta http-equiv="refresh" content="60" />{/if}
</svelte:head>

{#if desk}
	<Desk {desk} {initialView} />
{:else}
	<main class="not-ready">
		<h1>書桌還在準備中</h1>
		<p>伺服器正在拍第一張書桌的照片。拍好之後，這裡就會出現書桌，不用重新整理。</p>
	</main>
{/if}

<style>
	.not-ready {
		max-width: 34rem;
		margin: 18vh auto 0;
		padding: 0 1.5rem;
	}
	h1 {
		font-size: var(--step-3);
		font-weight: 400;
		line-height: 1.3;
		margin: 0 0 1rem;
	}
	p {
		font-size: var(--step-0);
		margin: 0 0 0.8rem;
	}
</style>

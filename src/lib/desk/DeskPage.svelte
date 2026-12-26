<script lang="ts">
	import Desk from './Desk.svelte';
	import type { Desk as DeskData } from './types';

	let { desk, initialView }: { desk: DeskData | null; initialView: 'desk' | 'board' } = $props();
</script>

{#if desk}
	<Desk {desk} {initialView} />
{:else}
	<main class="not-ready">
		<h1>書桌還在準備中</h1>
		<p>伺服器還沒算出第一張書桌的圖。算好之後，這裡就會出現書桌。</p>
		<p class="owner">主人：在伺服器上執行 <code>npm run render</code>，大約需要幾分鐘。</p>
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
	.owner {
		color: var(--graphite-soft);
	}
	code {
		padding: 0.1em 0.35em;
		background: rgb(251 250 247 / 0.7);
		border-radius: 3px;
		font-size: 0.92em;
	}
</style>

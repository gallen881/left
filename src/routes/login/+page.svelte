<script lang="ts">
	import BackTag from '#lib/BackTag.svelte';
	import Backdrop from '#lib/Backdrop.svelte';
	import Meta from '#lib/Meta.svelte';
	import Padlock from '#lib/Padlock.svelte';
	import { spaced } from '#lib/site.ts';
	import Sketch from '#lib/Sketch.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Meta title="{spaced(data.site.owner).trimStart()}的抽屜" />
<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<Backdrop src={data.backdrop} />
<BackTag />
<main>
	<form class="slip" method="POST" action={data.open ? '?/lock' : '?/unlock'}>
		<div class="lock"><Padlock open={data.open} shaking={!!form?.message} /></div>
		{#if data.open}
			<h1 class="visually-hidden">抽屜開著</h1>
			<div class="actions">
				<button class="pencil-button quiet">鎖起來</button>
				<a class="pencil-button confirm" href="/write">寫新的一篇</a>
			</div>
		{:else}
			<h1 class="visually-hidden">上鎖的抽屜</h1>
			<label class="visually-hidden" for="password">密碼</label>
			<div class="line">
				<input class="pencil-field" id="password" name="password" type="password" autocomplete="current-password" aria-invalid={!!form?.message} aria-describedby={form?.message ? 'message' : undefined} />
				<button class="pencil-button key"><Sketch name="key" /> 開鎖</button>
			</div>
			<p id="message" role="alert">{form?.message ?? ''}</p>
		{/if}
	</form>
</main>

<style>
	main {
		display: grid;
		place-items: center;
		min-height: 100vh;
		min-height: 100svh;
		padding: 5rem 1.5rem;
	}
	.slip {
		width: min(19rem, 100%);
		padding: 2.6rem 2rem 1.4rem;
		background: var(--paper);
		box-shadow: var(--shadow-paper);
		transform: rotate(-0.6deg);
	}
	.lock {
		width: 104px;
		margin: 0 auto 1.5rem;
	}
	.line {
		display: flex;
		align-items: flex-end;
		gap: 1.1rem;
	}
	input {
		text-align: center;
		letter-spacing: 0.2em;
	}
	.key {
		flex: none;
	}
	.key :global(svg) {
		width: 1.35em;
		height: 1.35em;
	}
	/* Room for the message is kept from the start, so the layout does not jump when it appears */
	#message {
		min-height: 1.8em;
		margin: 0.5rem 0 0;
		text-align: center;
	}
	.actions {
		padding-bottom: 0.8rem;
	}
</style>

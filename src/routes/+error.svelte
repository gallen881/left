<script lang="ts">
	import { page } from '$app/state';
	import Backdrop from '#lib/Backdrop.svelte';
	import Meta from '#lib/Meta.svelte';
</script>

<Meta title={page.status === 404 ? '桌上沒有這個東西' : '出了一點問題'} />

<Backdrop src={page.data.backdrop ?? null} />
<main class="lost">
	<div class="note">
		<svg class="pin" viewBox="0 0 20 20" aria-hidden="true">
			<ellipse cx="12" cy="13" rx="6.5" ry="5" fill="rgb(40 28 16 / 0.28)" />
			<circle cx="10" cy="10" r="7" fill="#9a3b2e" />
			<circle cx="7.6" cy="7.4" r="2.2" fill="rgb(255 255 255 / 0.45)" />
		</svg>
		{#if page.status === 404}
			<h1>桌上沒有這個東西</h1>
			<p>{page.error?.message && page.error.message !== 'Not Found' ? page.error.message : '可能被收起來了，或是網址打錯了。'}</p>
		{:else}
			<h1>出了一點問題</h1>
			<p>伺服器處理這一頁的時候出錯了。請稍後再試一次。</p>
		{/if}
		<a class="pencil-button" href="/">回到書桌</a>
	</div>
</main>

<style>
	.lost {
		display: grid;
		place-items: center;
		min-height: 100vh;
		min-height: 100svh;
		padding: 2rem;
	}
	.note {
		position: relative;
		width: min(26rem, 100%);
		padding: 3rem 2.2rem 2rem;
		background: #f3e3a1;
		box-shadow:
			1px 1px 1px rgb(45 32 20 / 0.18),
			6px 10px 18px -6px rgb(45 32 20 / 0.35);
		transform: rotate(-1.5deg);
	}
	.pin {
		position: absolute;
		top: 10px;
		left: 50%;
		width: 26px;
		height: 26px;
		margin-left: -13px;
	}
	h1 {
		margin: 0 0 0.6rem;
		font-size: var(--step-2);
		font-weight: 400;
		line-height: 1.35;
	}
	p {
		margin: 0 0 1.4rem;
		font-size: var(--step-0);
	}
</style>

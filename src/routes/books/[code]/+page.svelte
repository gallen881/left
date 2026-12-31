<script lang="ts">
	// A book from the desk, open in front of the reader: its title on the left page, the contents on the right, in the handwriting of its articles.
	import { enhance } from '$app/forms';
	import { navigating, page } from '$app/state';
	import '#lib/assets/article-hand/article-hand.css';
	import BackTag from '#lib/BackTag.svelte';
	import Backdrop from '#lib/Backdrop.svelte';
	import Contents from '#lib/Contents.svelte';
	import Meta from '#lib/Meta.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isDemo = $derived(data.articles.every((a) => a.isDemo));
	/** Sending the form takes ?edit off the address; the field stays as long as something is wrong with what was written */
	const editing = $derived(data.editing || !!form?.message);
	/** Taken from the desk just now: the cover swings open. Coming back from an article, the book is open already */
	const opening = navigating.from?.route.id === '/';
</script>

<Meta title={data.title} description={data.articles.slice(0, 6).map((a) => a.title).join('、')} />

<Backdrop src={page.data.backdrop ?? null} />
<div class={['room', { bare: !page.data.backdrop }]}>
	<BackTag />
	<main class={['book', { opening }]} style:--cover={data.cover ?? 'var(--graphite)'}>
		<div class="half left">
			<div class="page">
				<div class="name">
					{#if editing}
						<form method="POST" action="?/rename" {@attach enhance()}>
							<!-- svelte-ignore a11y_autofocus -->
							<input class="pencil-field" name="title" value={data.title} aria-label="書名" autocomplete="off" autofocus />
							<p class="message" role="alert">{form?.message ?? ''}</p>
							<div class="actions">
								<a class="pencil-button quiet" href={page.url.pathname}>不改了</a>
								<button class="pencil-button confirm">改好了</button>
							</div>
						</form>
					{:else}
						<h1 class="article-hand">{data.title}</h1>
						<p class="byline">
							<span class="article-hand">{data.articles.length} 篇</span>
							{#if isDemo}<span class="demo-stamp">示範</span>{/if}
							{#if data.mayEdit}<a href="?edit">修改</a>{/if}
						</p>
					{/if}
				</div>
			</div>
		</div>
		<div class="half right">
			<section class="page article-hand" aria-labelledby="contents">
				<h2 id="contents">目錄</h2>
				<Contents articles={data.articles} stamped={isDemo} />
			</section>
		</div>
	</main>
</div>

<style>
	.room {
		min-height: 100vh;
		min-height: 100svh;
		padding: clamp(4.5rem, 10vh, 7rem) 2rem 6rem;
	}
	/* Nothing rendered yet: just the wall and a little window light */
	.bare {
		background:
			radial-gradient(120% 80% at 15% 0%, rgb(255 246 228 / 0.55), transparent 60%),
			var(--wall);
	}
	.book {
		display: grid;
		grid-template-columns: 1fr 1fr;
		max-width: 66rem;
		margin: 0 auto;
		perspective: 2400px;
	}
	/* One half: a board of the cover, and the pages lying on it, which leave a rim of the cover around them */
	.half {
		--rim: 11px;
		display: grid;
		min-height: min(44rem, 76vh);
		background: linear-gradient(rgb(45 32 20 / 0.04), rgb(45 32 20 / 0.16)), var(--cover);
		box-shadow: 0 2px 3px rgb(45 32 20 / 0.2), 0 26px 44px -18px rgb(45 32 20 / 0.5);
	}
	.left {
		padding: var(--rim) 0 var(--rim) calc(var(--rim) + 6px);
		border-radius: 3px 0 0 3px;
		transform-origin: 100% 50%;
	}
	.right {
		padding: var(--rim) calc(var(--rim) + 6px) var(--rim) 0;
		border-radius: 0 3px 3px 0;
	}
	/* The edges of the pages below, and the shade where they bend into the spine */
	.page {
		min-width: 0;
		padding: clamp(2.4rem, 4.5vw, 4rem) clamp(1.6rem, 3.6vw, 3.4rem);
		background: linear-gradient(to var(--spine), transparent 80%, rgb(60 40 20 / 0.035) 90%, rgb(60 40 20 / 0.08) 96%, rgb(60 40 20 / 0.17)) var(--paper);
		box-shadow:
			calc(var(--out) * 1px) 0 #e2d9c7,
			calc(var(--out) * 2px) 0 #fbf8f1,
			calc(var(--out) * 3px) 0 #ddd3bf,
			calc(var(--out) * 4px) 0 #f8f4ea,
			calc(var(--out) * 5px) 0 #d8cdb8;
	}
	.left .page {
		--spine: right;
		--out: -1;
	}
	.right .page {
		--spine: left;
		--out: 1;
	}
	.name {
		position: sticky;
		top: 28vh;
		margin-top: clamp(1rem, 13vh, 8rem);
		text-align: center;
	}
	h1 {
		margin: 0 0 0.9rem;
		font-size: var(--step-3);
		font-weight: 400;
		line-height: 1.35;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	.byline {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 0.6em;
		margin: 0;
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	.byline .article-hand {
		font-size: var(--step-0);
	}
	form .pencil-field {
		font-size: var(--step-2);
		text-align: center;
	}
	.message {
		min-height: 1.8em;
		margin: 0.4rem 0;
	}
	h2 {
		margin: 0 0 1.2rem;
		font-size: var(--step-2);
		font-weight: 400;
		line-height: 1.4;
	}
	.right .page {
		--apart: 1.15rem;
		--entry: var(--step-1);
		--aside: var(--step-0);
	}
	.opening .left {
		animation: open 620ms cubic-bezier(0.3, 0.1, 0.2, 1) both;
	}
	@keyframes open {
		from {
			transform: rotateY(104deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.opening .left {
			animation: none;
		}
	}
	/* Too narrow for two pages: one sheet, with the title above the contents */
	@media (max-width: 760px) {
		.room {
			padding: calc(5.2rem + env(safe-area-inset-top)) 0.6rem calc(3rem + env(safe-area-inset-bottom));
		}
		.book {
			display: block;
		}
		.half {
			--rim: 8px;
			min-height: 0;
			padding: 0 var(--rim);
			background: none;
			box-shadow: none;
			animation: none;
		}
		.book {
			border-radius: 3px;
			background: linear-gradient(rgb(45 32 20 / 0.04), rgb(45 32 20 / 0.16)), var(--cover);
			box-shadow: 0 2px 3px rgb(45 32 20 / 0.2), 0 26px 44px -18px rgb(45 32 20 / 0.5);
		}
		.left {
			padding-top: var(--rim);
		}
		.right {
			padding-bottom: var(--rim);
		}
		.page {
			background: var(--paper);
			box-shadow: none;
		}
		.left .page {
			padding: 2.6rem 1.35rem 1.6rem;
		}
		.right .page {
			--entry: 1.1875rem;
			--aside: 1rem;
			min-height: 50vh;
			padding: 0.6rem 1.35rem 2.4rem;
		}
		.name {
			position: static;
			margin: 0;
		}
	}
</style>

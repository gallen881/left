<script lang="ts">
	// A sheet picked up from the desk to read. The reading pages will be planned separately later; this version aims for readability first.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import BackTag from './BackTag.svelte';
	import Backdrop from './Backdrop.svelte';

	let {
		byline,
		book = null,
		title,
		isDemo = false,
		accent = null,
		wide = false,
		note = null,
		edit = null,
		articleHand = false,
		children
	}: {
		/** The line below the title: a date, a number of photos */
		byline: string;
		/** Articles: the book this is in, which has the way to the others */
		book?: { title: string; href: string } | null;
		title: string;
		isDemo?: boolean;
		accent?: string | null;
		wide?: boolean;
		/** Essays: the whole page is the sticky note itself (in its paper colour), not something lying on white paper */
		note?: string | null;
		/** Owner only: the address for editing this piece */
		edit?: string | null;
		/** Articles: the title is in the same handwriting as the text */
		articleHand?: boolean;
		children: Snippet;
	} = $props();
</script>

<Backdrop src={page.data.backdrop ?? null} />
<div class={['reading-room', { bare: !page.data.backdrop }]}>
	<BackTag />
	{#if note}
		<main class="note" style:--paper={note}>
			<svg class="pin" viewBox="0 0 20 20" aria-hidden="true">
				<ellipse cx="12" cy="13" rx="6.5" ry="5" fill="rgb(40 28 16 / 0.28)" />
				<circle cx="10" cy="10" r="7" fill="#9a3b2e" />
				<circle cx="7.6" cy="7.4" r="2.2" fill="rgb(255 255 255 / 0.45)" />
			</svg>
			<h1 class="visually-hidden">{title}</h1>
			{@render children()}
			<p class="byline">{byline} {#if isDemo}<span class="demo-stamp">示範</span>{/if} {#if edit}<a href={edit}>修改</a>{/if}</p>
		</main>
	{:else}
		<main class={["sheet", { wide }]} style:--accent={accent ?? 'var(--graphite)'}>
			<span class="ribbon" aria-hidden="true"></span>
			<h1 class={{ 'article-hand': articleHand }}>{title}</h1>
			<p class="byline"><span>{#if book}<a href={book.href}>{book.title}</a>・{/if}{byline}</span> {#if isDemo}<span class="demo-stamp">示範</span>{/if} {#if edit}<a href={edit}>修改</a>{/if}</p>
			{@render children()}
		</main>
	{/if}
</div>

<style>
	.reading-room {
		min-height: 100vh;
		min-height: 100svh;
		padding: clamp(4.5rem, 10vh, 7rem) 1.5rem 6rem;
	}
	/* Nothing rendered yet: just the wall and a little window light */
	.reading-room.bare {
		background:
			radial-gradient(120% 80% at 15% 0%, rgb(255 246 228 / 0.55), transparent 60%),
			var(--wall);
	}
	.sheet {
		position: relative;
		max-width: 44rem;
		margin: 0 auto;
		padding: clamp(2.5rem, 6vw, 4.5rem) clamp(1.5rem, 6vw, 4.5rem) clamp(2.5rem, 5vw, 4rem);
		background: var(--paper);
		box-shadow: var(--shadow-paper);
	}
	.sheet.wide {
		max-width: 64rem;
	}
	.ribbon {
		position: absolute;
		top: -6px;
		right: clamp(2rem, 6vw, 4rem);
		width: 16px;
		height: 64px;
		background: var(--accent);
		clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 84%, 0 100%);
		filter: drop-shadow(1px 2px 1px rgb(45 32 20 / 0.25));
	}
	.byline {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin: 0 0 2.2rem;
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	h1 {
		margin: 0 0 0.5rem;
		font-size: var(--step-3);
		font-weight: 400;
		line-height: 1.3;
		text-wrap: balance;
	}
	/* Essays: an enlarged sticky note pinned to the middle of the wall */
	.reading-room:has(.note) {
		display: grid;
		place-items: center;
		padding-block: 5rem;
	}
	.note {
		position: relative;
		width: min(30rem, 100%);
		padding: 3.2rem 2.6rem 1.6rem;
		background-color: var(--paper);
		background-image: linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 40%, rgb(60 40 20 / 0.07));
		box-shadow:
			1px 1px 1px rgb(45 32 20 / 0.18),
			8px 14px 24px -8px rgb(45 32 20 / 0.38);
		font-size: var(--step-2);
		line-height: 1.75;
		transform: rotate(-1.2deg);
	}
	.note :global(p) {
		margin: 0;
		text-wrap: pretty;
	}
	.note .byline {
		margin: 1.6rem 0 0;
		font-size: var(--step--1);
		line-height: 1.4;
	}
	/* On a phone the paper reaches almost to the edges of the screen, so a line still holds enough characters */
	@media (max-width: 640px) {
		.reading-room {
			padding: calc(5.2rem + env(safe-area-inset-top)) 0.6rem calc(3rem + env(safe-area-inset-bottom));
		}
		.reading-room:has(.note) {
			padding-inline: 1.1rem;
		}
		.sheet {
			padding: 2.4rem 1.35rem 2.4rem;
		}
		.ribbon {
			right: 1.35rem;
		}
		.sheet h1 {
			margin-right: 2rem;
		}
		.note {
			padding: 3.2rem 1.7rem 1.4rem;
		}
	}
	.pin {
		position: absolute;
		top: 12px;
		left: 50%;
		width: 28px;
		height: 28px;
		margin-left: -14px;
	}
</style>

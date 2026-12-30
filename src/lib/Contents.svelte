<script lang="ts">
	// The list of contents of a book: a title, a row of dots, and where a book has its page number, the date.
	import type { Chapter } from './desk/types';

	let { articles, stamped }: { articles: (Chapter & { summary?: string })[]; /** The whole book is demo content and says so already */ stamped: boolean } = $props();
</script>

<ol>
	{#each articles as a (a.href)}
		<li>
			<a href={a.href}>
				<span class="name">{a.title} {#if a.isDemo && !stamped}<span class="demo-stamp">示範</span>{/if}</span>
				<span class="dots" aria-hidden="true"></span>
				<span class="date">{a.date}</span>
			</a>
			{#if a.summary}<p>{a.summary}</p>{/if}
		</li>
	{/each}
</ol>

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		margin-top: var(--apart, 0.55rem);
	}
	a {
		display: flex;
		align-items: baseline;
		align-items: last baseline;
		gap: 0.5em;
		padding: 0.2rem 0;
		line-height: 1.6;
		text-decoration: none;
	}
	/* The sizes can be set from outside: handwriting has thin strokes and needs larger ones */
	.name {
		font-size: var(--entry, inherit);
		min-width: 0;
		overflow-wrap: anywhere;
		text-wrap: pretty;
		text-decoration: underline 1.5px transparent;
		text-underline-offset: 0.28em;
		transition: text-decoration-color 160ms ease;
	}
	a:hover .name {
		text-decoration-color: currentColor;
	}
	/* A stamp, whatever hand the page is written in and however large */
	.demo-stamp {
		font-size: 0.7rem;
		font-family: var(--hand);
	}
	.dots {
		flex: 1 0 1.4rem;
		border-bottom: 2px dotted var(--graphite-faint);
		transition: border-color 160ms ease;
	}
	a:hover .dots {
		border-color: var(--graphite-soft);
	}
	.date {
		flex: none;
		color: var(--graphite-soft);
		font-size: var(--aside, var(--step--1));
	}
	p {
		margin: 0;
		color: var(--graphite-soft);
		font-size: var(--aside, var(--step--1));
		line-height: 1.7;
		text-wrap: pretty;
	}
</style>

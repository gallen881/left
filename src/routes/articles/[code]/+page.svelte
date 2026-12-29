<script lang="ts">
	import '#lib/assets/article-hand/article-hand.css';
	import Meta from '#lib/Meta.svelte';
	import Reading from '#lib/Reading.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Meta title={data.title} description={data.summary} />

<Reading byline={data.date} book={data.book} title={data.title} isDemo={data.isDemo} accent={data.accent} edit={data.edit} articleHand>
	<article class="prose article-hand">{@html data.html}</article>
	<a class="pencil-button contents" href={data.book.href}>
		<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M18 8.2 C14 7.6 9 8.4 3 8" /><path d="M7.4 3.6 L2.6 8 L7.2 12.6" /></svg>
		回到目錄
	</a>
</Reading>

<style>
	.contents {
		margin-top: 3rem;
	}
	svg {
		width: 1.15em;
		height: 1em;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: translate 220ms var(--ease-out);
	}
	.contents:hover svg {
		translate: -3px 0;
	}
</style>

<script lang="ts">
	// A closer look at one note on the board: the whole text, the full photo, links that can be clicked. The owner can tear it up here.
	import BigNote from './BigNote.svelte';
	import Sheet from './Sheet.svelte';
	import Sticker from './Sticker.svelte';
	import TearButton from './TearButton.svelte';
	import type { Note } from './types';

	let {
		note,
		side,
		owner,
		tape,
		onclose,
		onremove,
		ontorn
	}: {
		note: Note;
		side: 'left' | 'right';
		owner: boolean;
		tape: string;
		onclose: () => void;
		onremove: () => Promise<boolean>;
		ontorn: () => void;
	} = $props();

	let sheet = $state<HTMLElement>();
	let tear = $state<'whole' | 'half' | 'torn'>('whole');
	const p = $derived((note.payload ?? {}) as { viewBox?: string; paths?: string[]; sticker?: string; file?: string; width?: number; height?: number });

	$effect(() => {
		note.id;
		sheet?.focus({ preventScroll: true });
	});
</script>

<Sheet bind:element={sheet} {side} accent={note.kind === 'sticker' ? null : note.color} label="{note.authorName}的便條紙" onpushed={onclose}>
	<BigNote kind={note.kind} color={note.color} n={note.id} tape={note.isOwner ? tape : null} {tear}>
		{#if note.kind === 'text'}
			<div class="words article-hand">{@html note.html}</div>
		{:else if note.kind === 'doodle'}
			<svg class="doodle" viewBox={p.viewBox ?? '0 0 100 100'} role="img" aria-label={note.excerpt ? `塗鴉：${note.excerpt}` : '手繪塗鴉'}>
				{#each p.paths ?? [] as d}<path {d} />{/each}
			</svg>
			{#if note.excerpt}<p class="caption article-hand">{note.excerpt}</p>{/if}
		{:else if note.kind === 'image'}
			<img src="/media/{p.file}" alt={note.excerpt || '便條紙上的圖片'} width={p.width} height={p.height} />
			{#if note.excerpt}<p class="caption article-hand">{note.excerpt}</p>{/if}
		{:else}
			<div class="stuck"><Sticker name={p.sticker ?? ''} /></div>
		{/if}
		{#if note.kind !== 'sticker'}
			<p class="by article-hand">— {note.authorName}{#if note.isOwner}<span class="visually-hidden">（主人）</span>{/if}</p>
		{/if}
	</BigNote>
	<p class="byline">{note.date} {#if note.isDemo}<span class="demo-stamp">示範</span>{/if}</p>
	<div class="actions" style:visibility={tear === 'torn' ? 'hidden' : undefined}>
		<button class={['pencil-button', { quiet: tear !== 'half' }]} type="button" onclick={() => (tear === 'half' ? (tear = 'whole') : onclose())}>{tear === 'half' ? '不撕了' : '貼回去'}</button>
		{#if owner}<span class={['tear', { confirm: tear !== 'whole' }]}><TearButton bind:tear what="這張便條紙" {onremove} {ontorn} /></span>{/if}
	</div>
</Sheet>

<style>
	.words {
		min-height: calc(1.85em * 3);
		overflow-wrap: anywhere;
		font-size: var(--step-1);
		line-height: 1.85;
		text-wrap: pretty;
	}
	.words :global(p) {
		margin: 0 0 0.35em;
	}
	.words :global(ul),
	.words :global(ol) {
		margin: 0;
		padding-left: 1.2em;
	}
	.words :global(blockquote) {
		margin: 0 0 0.4em;
		color: var(--graphite-soft);
	}
	.doodle {
		display: block;
		width: 100%;
		fill: none;
		stroke: var(--graphite);
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	img {
		display: block;
		width: 100%;
		height: auto;
		max-height: 58vh;
		object-fit: contain;
		background: rgb(45 32 20 / 0.06);
	}
	.stuck {
		width: 62%;
		margin: 0.6rem auto;
	}
	.caption {
		margin: 0.5rem 0 0;
		line-height: 1.6;
	}
	.by {
		margin: 0.6rem 0 0;
		color: var(--graphite-soft);
	}
	.byline {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin: 0 0 0.9rem;
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	.tear {
		display: flex;
		align-items: center;
		gap: 0.4rem 1rem;
	}
</style>

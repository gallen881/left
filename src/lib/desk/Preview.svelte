<script lang="ts">
	// The preview: click something on the desk to take a first look. Esc, the button that puts it back, or clicking something else replaces it.
	import type { Arrangement } from './arrangement.svelte';
	import Envelope from './Envelope.svelte';
	import LockForm from './LockForm.svelte';
	import Contents from '../Contents.svelte';
	import Miniature from '../Miniature.svelte';
	import { PIECE_NAMES } from './names';
	import Sheet from './Sheet.svelte';
	import Stamp from './Stamp.svelte';
	import type { SiteChange } from '../site';
	import type { DeskObject, WaitingPhoto } from './types';

	let {
		object,
		side,
		plan = null,
		waiting = [],
		onputup,
		onremove,
		ontorn,
		onstamp,
		onclose,
		onunlock
	}: {
		object: DeskObject;
		side: 'left' | 'right';
		/** The owner has the tape in hand: things in the right drawer can be taken out and placed */
		plan?: Arrangement | null;
		/** Photos waiting in the envelope */
		waiting?: WaitingPhoto[];
		onputup: (id: number) => Promise<void>;
		onremove: (id: number) => Promise<boolean>;
		ontorn: () => void;
		onstamp: (change: SiteChange) => Promise<boolean>;
		onclose: () => void;
		onunlock: () => Promise<void>;
	} = $props();

	let sheet = $state<HTMLElement>();
	const c = $derived(object.content);
	const id = $derived(object.id); // New data for the same object must not take the focus away from what is being written

	$effect(() => {
		id; // move focus to the sheet whenever a new object is opened
		(sheet?.querySelector<HTMLElement>('input') ?? sheet)?.focus({ preventScroll: true });
	});
</script>

{#snippet arrow()}
	<svg class="arrow" viewBox="0 0 20 16" aria-hidden="true">
		<path d="M2 8.2 C6 7.6 11 8.4 17 8" />
		<path d="M12.6 3.6 L17.4 8 L12.8 12.6" />
	</svg>
{/snippet}

<Sheet bind:element={sheet} {side} small={c.type === 'lock'} accent={object.color} labelledby="preview-title" onpushed={onclose}>
	{#if c.type === 'book'}
		<h2 id="preview-title">{c.title}</h2>
		<p class="byline">{c.count} 篇 {#if c.isDemo}<span class="demo-stamp">示範</span>{/if}</p>
		<div class="contents"><Contents articles={c.articles} stamped={c.isDemo} /></div>
		<div class="actions">
			<a class="pencil-button" href={c.href}>打開這本書 {@render arrow()}</a>
			<button class="pencil-button quiet" type="button" onclick={onclose}>放回桌上</button>
		</div>
	{:else if c.type === 'essay'}
		<h2 id="preview-title" class="visually-hidden">隨筆：{c.excerpt}</h2>
		<div class="essay" style:--paper={object.color ?? '#f3e3a1'}>
			<div class="article-hand">{@html c.html}</div>
			<p class="byline">{c.date} {#if c.isDemo}<span class="demo-stamp">示範</span>{/if}</p>
		</div>
		<div class="actions">
			<a class="pencil-button" href={c.href}>打開這張便利貼 {@render arrow()}</a>
			<button class="pencil-button quiet" type="button" onclick={onclose}>放回桌上</button>
		</div>
	{:else if c.type === 'album'}
		<h2 id="preview-title">{c.title}</h2>
		<p class="byline">{c.date}・{c.count} 張 {#if c.isDemo}<span class="demo-stamp">示範</span>{/if}</p>
		{#if c.description}<p class="summary">{c.description}</p>{/if}
		<ul class="prints" aria-label="相簿裡的前幾張相片">
			{#each c.photos as p, i}
				<li style:--tilt="{[-3, 2, -1.5, 3][i % 4]}deg">
					<img src={p.small} alt={p.caption} width={p.width} height={p.height} loading="lazy" />
				</li>
			{/each}
		</ul>
		<div class="actions">
			<a class="pencil-button" href={c.href}>翻開相簿 {@render arrow()}</a>
			<button class="pencil-button quiet" type="button" onclick={onclose}>放回桌上</button>
		</div>
	{:else if c.type === 'lock'}
		<h2 id="preview-title" class="visually-hidden">上鎖的抽屜</h2>
		<LockForm {onunlock} />
	{:else if c.type === 'envelope'}
		<h2 id="preview-title" class="visually-hidden">信封：訪客寄來的相片</h2>
		<Envelope photos={waiting} {onputup} {onremove} {ontorn} />
		<div class="actions put-away">
			<button class="pencil-button quiet" type="button" onclick={onclose}>放回抽屜</button>
		</div>
	{:else if c.type === 'tool'}
		<h2 id="preview-title" class="visually-hidden">印章：網站的名字、圖示和連結的樣子</h2>
		<Stamp {onstamp} {onclose} />
	{:else if c.type === 'drawer' && plan}
		<h2 id="preview-title">收起來的東西</h2>
		<!-- The things in the drawer themselves: click one to put it on the desk -->
		<ul class="shelf">
			{#each plan.shelf as t (t.object.id)}
				<li>
					<button type="button" aria-label="把{t.kind === 'decor' ? '擺飾' : PIECE_NAMES[t.kind]}「{t.title}」拿到桌上" onclick={() => plan.takeOut(t)}>
						<Miniature kind={t.object.kind} color={t.object.color} />
						<span>{t.title}</span>
					</button>
				</li>
			{:else}
				<li class="nothing" aria-label="抽屜是空的"></li>
			{/each}
		</ul>
		<div class="actions">
			<button class="pencil-button quiet" type="button" onclick={onclose}>關上抽屜</button>
		</div>
	{:else if c.type === 'drawer'}
		<h2 id="preview-title">收起來的東西{#if c.items.length}<span class="count">（{c.items.length} 件）</span>{/if}</h2>
		{#if c.items.length}
			<ul class="archive">
				{#each c.items as item}
					<li>
						<a href={item.href}>{item.title}</a>
						<span class="when">
							{PIECE_NAMES[item.kind]}・{item.detail}
							{#if item.isDemo}<span class="demo-stamp">示範</span>{/if}
						</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="summary">空的</p>
		{/if}
		<div class="actions">
			<button class="pencil-button quiet" type="button" onclick={onclose}>關上抽屜</button>
		</div>
	{/if}
</Sheet>

<style>
	.byline {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin: 0 0 1.1rem;
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	h2 {
		margin: 0 0 0.35rem;
		font-size: var(--step-2);
		font-weight: 400;
		line-height: 1.35;
		text-wrap: balance;
	}
	.contents {
		margin: 0 0 1.4rem;
	}
	.summary {
		margin: 0 0 1.4rem;
		font-size: var(--step-0);
		line-height: 1.95;
	}
	.essay {
		margin: 0.6rem 0 1.6rem;
		padding: 1.4rem 1.3rem;
		background: var(--paper);
		box-shadow: 2px 4px 10px -4px rgb(45 32 20 / 0.3);
		font-size: var(--step-1);
		line-height: 1.85;
		transform: rotate(-1deg);
	}
	.essay :global(p) {
		margin: 0;
	}
	.essay .byline {
		margin: 0.9rem 0 0;
		line-height: 1.4;
	}
	.count {
		margin-left: 0.2em;
		color: var(--graphite-soft);
		font-size: var(--step-0);
	}
	.prints {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.9rem;
		margin: 0 0 1.6rem;
		padding: 0;
		list-style: none;
	}
	.prints li {
		padding: 6px 6px 14px;
		background: #fffdf9;
		box-shadow: 1px 2px 5px -1px rgb(45 32 20 / 0.3);
		transform: rotate(var(--tilt));
	}
	.prints img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 10;
		object-fit: cover;
	}
	.archive {
		margin: 0 0 1.4rem;
		padding: 0;
		list-style: none;
	}
	.archive li {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		padding: 0.7rem 0;
		border-bottom: 1px dashed var(--graphite-faint);
	}
	.archive .when {
		display: flex;
		align-items: center;
		gap: 0.5em;
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	.archive a {
		align-self: flex-start;
		text-wrap: pretty;
	}
	.shelf {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 1.1rem 1rem;
		margin: 0.8rem 0 1.6rem;
		padding: 0;
		list-style: none;
	}
	.shelf button {
		display: grid;
		gap: 0.2rem;
		width: 100%;
		padding: 0.5rem;
		border: 0;
		background: none;
		font-size: var(--step--1);
		line-height: 1.5;
		text-align: center;
		text-wrap: balance;
		cursor: pointer;
	}
	.shelf :global(svg) {
		width: min(100%, 118px);
		margin: 0 auto;
		transition: translate 220ms var(--ease-out);
	}
	.shelf button:hover :global(svg) {
		translate: 0 -5px;
	}
	/* The empty drawer: only its bottom board */
	.nothing {
		grid-column: 1 / -1;
		height: 84px;
		background: linear-gradient(180deg, rgb(45 32 20 / 0.2), rgb(45 32 20 / 0.05) 35%);
		box-shadow: inset 0 3px 7px rgb(45 32 20 / 0.24);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem 1.6rem;
	}
	.put-away {
		margin-top: 1.2rem;
	}
	.arrow {
		width: 1.15em;
		height: 1em;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: translate 220ms var(--ease-out);
	}
	.pencil-button:hover .arrow {
		translate: 3px 0;
	}
</style>

<script lang="ts">
	// Writing a note: choose a kind of paper, then write, doodle, add a photo or pick a sticker, and press the pin to put it up.
	// The desk keeps what has not been put up yet, so it is still there after closing and opening again.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { spaced } from '../site';
	import Sketch from '../Sketch.svelte';
	import BigNote from './BigNote.svelte';
	import Doodle from './Doodle.svelte';
	import NoteKindIcon from './NoteKindIcon.svelte';
	import { LIMIT, PAPERS, STICKERS, type NoteDraft, type NoteKind, type StickerName } from './notes';
	import Sheet from './Sheet.svelte';
	import { shrinkPhoto } from './shrink-photo';
	import Sticker from './Sticker.svelte';

	let {
		draft = $bindable(),
		owner,
		tape,
		onclose,
		onposted
	}: {
		draft: NoteDraft;
		/** The owner does not need to review their own photos */
		owner: boolean;
		tape: string;
		onclose: () => void;
		onposted: (posted: { id: number; waiting: boolean }) => void;
	} = $props();

	const KINDS: [NoteKind, string][] = [['text', '寫字'], ['doodle', '塗鴉'], ['image', '相片'], ['sticker', '貼紙']];
	let sheet = $state<HTMLElement>();
	let html = $state<string | null>(null); // Set while previewing
	let message = $state('');
	let pending = $state(false);
	let developing = $state(false);

	const left = $derived(LIMIT.text - [...draft.text].length);
	const ready = $derived(draft.kind === 'text' ? !!draft.text.trim() : draft.kind === 'doodle' ? !!draft.strokes.length : draft.kind === 'image' ? !!draft.photo : true);

	onMount(() => (sheet?.querySelector<HTMLElement>('textarea') ?? sheet?.querySelector<HTMLElement>('input:checked'))?.focus({ preventScroll: true }));

	async function look() {
		message = '';
		try {
			const res = await fetch('/notes/proof', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: draft.text }) });
			if (res.ok) return void (html = (await res.json()).html);
		} catch {}
		message = '現在看不到樣子，請再試一次。';
	}

	async function choose(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (!file) return;
		message = '';
		developing = true;
		const blob = await shrinkPhoto(file);
		developing = false;
		if (!blob) return void (message = '這張圖片打不開，請換一張。');
		if (draft.photo) URL.revokeObjectURL(draft.photo.url);
		draft.photo = { blob, url: URL.createObjectURL(blob) };
	}

	async function post(e: SubmitEvent) {
		e.preventDefault();
		if (pending) return;
		message = '';
		// The pen stops at whatever is missing
		if (!ready || (draft.kind !== 'sticker' && !draft.name.trim())) {
			message = ready ? '還沒有簽名。' : { text: '還沒有寫字。', doodle: '還沒有畫。', image: '還沒有放相片。', sticker: '' }[draft.kind];
			html = null;
			return sheet?.querySelector<HTMLElement>(ready ? '[name=name]' : 'textarea, [type=file]')?.focus();
		}
		const form = new FormData();
		form.set('kind', draft.kind);
		form.set('color', draft.color);
		form.set('name', draft.name);
		form.set('body', draft.kind === 'text' ? draft.text : draft.caption);
		if (draft.kind === 'doodle') form.set('strokes', JSON.stringify(draft.strokes));
		if (draft.kind === 'sticker') form.set('sticker', draft.sticker);
		if (draft.kind === 'image' && draft.photo) form.set('photo', draft.photo.blob, 'photo.jpg');
		pending = true;
		try {
			const res = await fetch('/notes', { method: 'POST', body: form });
			const answer = await res.json().catch(() => null);
			if (res.ok) return onposted(answer);
			message = answer?.message ?? '沒有貼成，請再試一次。';
		} catch {
			message = '連不上伺服器，請再試一次。';
		} finally {
			pending = false;
		}
	}
</script>

{#snippet signature()}
	<label class={['sign', { 'article-hand': html !== null }]}>
		<span aria-hidden="true">—</span>
		<input class="pencil-field" name="name" bind:value={draft.name} maxlength={LIMIT.name} autocomplete="nickname" placeholder="名字" aria-label="你的名字，會寫在便條紙上" />
	</label>
{/snippet}

{#snippet caption(hint: string)}
	<input class="caption" bind:value={draft.caption} maxlength={LIMIT.caption} autocomplete="off" placeholder={hint} aria-label="{hint}，可以不寫" />
{/snippet}

<Sheet bind:element={sheet} side="right" accent={draft.color} label="寫一張便條紙" tall onpushed={onclose}>
	<form onsubmit={post} oninput={() => (message = '')}>
		<fieldset class="pick kinds">
			<legend class="visually-hidden">要貼什麼</legend>
			{#each KINDS as [kind, name]}
				<label class="named" data-name={name}>
					<input class="visually-hidden" type="radio" name="kind" value={kind} aria-label={name} bind:group={draft.kind} onchange={() => (html = null)} />
					<NoteKindIcon {kind} color={draft.color} sticker={draft.sticker} />
				</label>
			{/each}
		</fieldset>

		{#if draft.kind === 'sticker'}
			<!-- A whole sheet of stickers: choose one and it lifts off the backing -->
			<fieldset class="backing">
				<legend class="visually-hidden">選一張貼紙</legend>
				{#each Object.entries(STICKERS) as [value, name]}
					<label>
						<input class="visually-hidden" type="radio" name="sticker" {value} aria-label={name} checked={draft.sticker === value} onchange={() => (draft.sticker = value as StickerName)} />
						<Sticker name={value} />
					</label>
				{/each}
			</fieldset>
		{:else}
			<div class={{ square: draft.kind !== 'text' }}>
				<BigNote kind={draft.kind} color={draft.kind === 'image' ? '#fffdf9' : draft.color} tape={owner ? tape : null}>
					{#if draft.kind === 'text'}
						{#if html !== null}
							<div class="words article-hand">{@html html}</div>
						{:else}
							<textarea bind:value={draft.text} maxlength={LIMIT.text} aria-label="便條紙的內容，可以用 Markdown"></textarea>
						{/if}
					{:else if draft.kind === 'doodle'}
						<Doodle bind:strokes={draft.strokes} />
						{@render caption('畫的是什麼')}
					{:else}
						<label class={['film', { developing }]}>
							<input class="visually-hidden" type="file" accept="image/*" aria-label={draft.photo ? '換一張相片' : '放一張相片'} onchange={choose} />
							{#if draft.photo}<img src={draft.photo.url} alt="要貼的相片" />{:else}<Sketch name="camera" />{/if}
						</label>
						{@render caption('寫在相片下面')}
					{/if}
					{@render signature()}
				</BigNote>
			</div>
		{/if}

		{#if draft.kind === 'text' || draft.kind === 'doodle'}
			<div class="tray">
				<fieldset class="papers">
					<legend class="visually-hidden">紙的顏色</legend>
					{#each PAPERS as p}
						<label style:--paper={p.color}>
							<input class="visually-hidden" type="radio" name="color" value={p.color} aria-label={p.name} bind:group={draft.color} />
						</label>
					{/each}
				</fieldset>
				{#if draft.kind === 'text' && left <= 40 && html === null}<span class="left" role="status">還能寫 {left} 字</span>{/if}
				{#if draft.kind === 'doodle'}
					<button class="icon named" type="button" aria-label="擦掉最後一筆" data-name="擦掉一筆" disabled={!draft.strokes.length} onclick={() => (draft.strokes = draft.strokes.slice(0, -1))}><Sketch name="undo" /></button>
				{:else if html === null}
					<button class="icon named" type="button" aria-label="先看看貼上去的樣子" data-name="看看樣子" disabled={!ready} onclick={look}><Sketch name="glasses" /></button>
				{:else}
					<button class="icon named" type="button" aria-label="繼續寫" data-name="繼續寫" onclick={() => (html = null)}><Sketch name="pencil" /></button>
				{/if}
			</div>
		{/if}

		<p class="message" role="alert">{message}</p>
		<div class="actions">
			<button class="pencil-button quiet" type="button" onclick={onclose}>收起來</button>
			<span class="final">{draft.kind === 'image' && !owner ? `${spaced(page.data.site.owner)}看過才會貼出去` : '貼了就不能改'}</span>
			<button class="pencil-button" aria-busy={pending} disabled={pending || developing}><Sketch name="pin" /> 貼上去</button>
		</div>
	</form>
</Sheet>

<style>
	.kinds {
		justify-content: center;
		gap: 0.9rem;
		margin: 0 0 1.2rem;
	}
	.kinds label {
		width: 66px;
		padding: 0.2rem 0.3rem 0.7rem;
	}
	textarea,
	.words {
		display: block;
		width: 100%;
		min-height: calc(1.85em * 5);
		font-size: var(--step-1);
		line-height: 1.85;
	}
	textarea {
		max-height: calc(1.85em * 9);
		padding: 0;
		border: 0;
		background: none;
		color: var(--graphite);
		font-family: inherit;
		resize: none;
		field-sizing: content;
	}
	/* Doodles and photos are square: they shrink in a short window, so the buttons are not pushed out of view */
	.square {
		max-width: min(36vh, 22rem, 100vh - 30rem);
		margin: 0 auto;
	}
	@media (max-width: 640px) and (orientation: portrait) {
		.square {
			max-width: clamp(12rem, 92dvh - 25rem, 22rem);
		}
	}
	/* The visible cursor is enough while writing; no extra box on the paper */
	textarea:focus-visible,
	.caption:focus-visible {
		outline: 2px solid transparent;
		box-shadow: none;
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
	.caption {
		display: block;
		width: 100%;
		margin: 0.4rem 0 0;
		padding: 0.1rem 0;
		border: 0;
		background: none;
		color: var(--graphite);
		font: inherit;
	}
	.caption::placeholder,
	.sign input::placeholder {
		color: var(--graphite-soft);
		opacity: 1;
	}
	.sign {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		width: 11rem;
		max-width: 100%;
		margin-top: 0.4rem;
		color: var(--graphite-soft);
	}
	/* Film: empty until a photo is added, with a camera drawn on it */
	.film {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		overflow: hidden;
		background: linear-gradient(160deg, #d8d2c2, #bfb8a6);
		box-shadow: inset 0 0 0 1px rgb(45 32 20 / 0.12);
		font-size: 2.2rem;
		cursor: pointer;
	}
	.film :global(svg) {
		transition: translate 220ms var(--ease-out);
	}
	.film:hover :global(svg) {
		translate: 0 -4px;
	}
	.film:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 3px;
	}
	.film img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.developing :global(svg) {
		animation: blink 900ms ease-in-out infinite alternate;
	}
	@keyframes blink {
		to {
			opacity: 0.35;
		}
	}
	/* The backing sheet of the stickers */
	.backing {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.9rem 0.8rem;
		margin: 0.4rem 0 1.2rem;
		padding: 1.4rem 1.1rem;
		border: 0;
		background: linear-gradient(170deg, #e9e4d9, #ddd6c8);
		box-shadow: 2px 4px 10px -4px rgb(45 32 20 / 0.3);
		transform: rotate(-1deg);
	}
	.backing label {
		aspect-ratio: 1;
		cursor: pointer;
		transition:
			translate 260ms var(--ease-out),
			scale 260ms var(--ease-out),
			rotate 260ms var(--ease-out);
	}
	.backing label:hover {
		translate: 0 -3px;
	}
	.backing label:has(:checked) {
		translate: 0 -5px;
		scale: 1.16;
		rotate: 6deg;
	}
	.backing label:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 2px;
	}
	.tray {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 2.6rem;
	}
	.papers {
		display: flex;
		gap: 0.55rem;
		margin: 0;
		padding: 0;
		border: 0;
	}
	/* Paper colours: a few small slips; the chosen one lifts, with a pencil line below */
	.papers label {
		position: relative;
		width: 28px;
		height: 28px;
		background: linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(60 40 20 / 0.07)), var(--paper);
		box-shadow: 1px 2px 4px -1px rgb(45 32 20 / 0.34);
		cursor: pointer;
		transition: translate 220ms var(--ease-out);
	}
	.papers label:hover {
		translate: 0 -2px;
	}
	.papers label:has(:checked) {
		translate: 0 -5px;
	}
	.papers label:has(:checked)::after {
		content: '';
		position: absolute;
		inset: auto -2px -10px;
		height: 6px;
		background: var(--stroke) 50% / 100% 100% no-repeat;
	}
	.papers label:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 3px;
	}
	.icon {
		padding: 0.5rem;
		border: 0;
		background: none;
		cursor: pointer;
	}
	.tray .icon {
		margin-left: auto;
	}
	.left {
		margin-left: auto;
		color: var(--graphite-soft);
		font-size: var(--step--1);
		font-variant-numeric: tabular-nums;
	}
	.left + .icon {
		margin-left: 0;
	}
	.message {
		min-height: 1.8em;
		margin: 0.2rem 0;
	}
	/* Slips of paper large enough for a finger */
	@media (pointer: coarse) {
		.papers {
			gap: 0.7rem;
		}
		.papers label {
			width: 34px;
			height: 34px;
		}
	}
	.actions {
		flex-wrap: nowrap;
		gap: 0.9rem;
	}
	.actions button {
		flex: none;
	}
	.actions :global(svg) {
		width: 1.25em;
		height: 1.25em;
	}
	.pencil-button:active :global(svg) {
		translate: 0 3px;
	}
	.final {
		margin-left: auto;
		text-align: right;
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	button:disabled {
		color: color-mix(in srgb, var(--graphite) 45%, transparent);
		cursor: default;
	}
</style>

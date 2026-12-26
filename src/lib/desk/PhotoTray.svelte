<script lang="ts" module>
	/** A photo laid out on the paper: queued, being sent (it develops slowly, like an instant photo), sent, or failed. */
	export interface Print {
		key: number;
		/** The saved file name; empty until it has reached the server */
		file: string;
		caption: string;
		url: string;
		state: 'queued' | 'sending' | 'ready' | 'failed';
		sent: number;
		source?: File;
	}
	let keys = 0;
	export const printOf = (p: { file: string; caption: string }): Print => ({ ...p, key: ++keys, url: `/media/${smallOf(p.file)}`, state: 'ready', sent: 1 });
</script>

<script lang="ts">
	// Making an album: the photos are laid out, dragged into order and captioned below. The last one is an empty film; press it to add more.
	import { flip } from 'svelte/animate';
	import { ALBUM_MAX, smallOf } from '../photos';
	import Sketch from '../Sketch.svelte';
	import { loaded } from './loaded';
	import { imagesIn, readyPhoto, sendPhoto } from './send-photo';

	let { photos = $bindable(), trouble = $bindable() }: { photos: Print[]; trouble: string } = $props();

	let tray = $state<HTMLElement>();
	let working = false;
	let held = $state<{ key: number; dx: number; dy: number } | null>(null);
	/** The one just removed, which can still be put back */
	let gone = $state.raw<{ print: Print; at: number } | null>(null);
	const find = (key: number) => photos.find((p) => p.key === key);

	export function add(files: File[]) {
		trouble = '';
		const room = ALBUM_MAX - photos.length;
		if (files.length > room) trouble = `一本相簿最多放 ${ALBUM_MAX} 張。`;
		photos.push(...files.slice(0, room).map((source): Print => ({ key: ++keys, file: '', caption: '', url: '', state: 'queued', sent: 0, source })));
		work();
	}

	/** Send one at a time, in order */
	async function work() {
		if (working) return;
		working = true;
		for (let p; (p = photos.find((x) => x.state === 'queued')); ) {
			const { key } = p, source = p.source!;
			p.state = 'sending';
			const blob = await readyPhoto(source);
			if (!blob) {
				trouble = `「${source.name}」打不開，請換成 JPG、PNG 或 WebP。`;
				photos = photos.filter((x) => x.key !== key);
				continue;
			}
			const url = URL.createObjectURL(blob);
			const now = find(key);
			if (now) now.url = url;
			try {
				const file = await sendPhoto(blob, (share) => {
					const at = find(key);
					if (at) at.sent = share;
				});
				const done = find(key) ?? (gone?.print.key === key ? gone.print : null);
				if (done) Object.assign(done, { file, state: 'ready', sent: 1, source: undefined });
			} catch (e) {
				const failed = find(key);
				if (failed) failed.state = 'failed';
				trouble = (e as Error).message;
			}
		}
		working = false;
	}

	function again(p: Print) {
		trouble = '';
		if (p.url) URL.revokeObjectURL(p.url);
		Object.assign(p, { state: 'queued', url: '', sent: 0 });
		work();
	}

	function choose(e: Event & { currentTarget: HTMLInputElement }) {
		add(imagesIn(e.currentTarget.files));
		e.currentTarget.value = '';
	}

	function move(key: number, to: number) {
		const from = photos.findIndex((p) => p.key === key);
		to = Math.max(0, Math.min(photos.length - 1, to));
		if (from < 0 || from === to) return;
		photos.splice(to, 0, ...photos.splice(from, 1));
	}

	/** After removing one, focus stays at the same position */
	function remove(at: number) {
		gone = { print: photos[at], at };
		photos.splice(at, 1);
		requestAnimationFrame(() => tray?.querySelector<HTMLElement>('.put-back')?.focus());
	}
	function putBack() {
		if (!gone) return;
		const { print, at } = gone;
		photos.splice(at, 0, print);
		gone = null;
		if (print.state === 'queued') work();
		requestAnimationFrame(() => tray?.querySelectorAll<HTMLElement>('.print')[at]?.focus());
	}

	/** Dragging a photo: it follows the hand and takes whichever place it passes over */
	function grab(e: PointerEvent, key: number) {
		if (e.button || !tray) return;
		const cells = [...tray.querySelectorAll('li:not(.last)')].map((li) => {
			const r = li.getBoundingClientRect();
			return { x: r.x + r.width / 2 + scrollX, y: r.y + r.height / 2 + scrollY };
		});
		const start = photos.findIndex((p) => p.key === key);
		const from = { x: e.clientX + scrollX, y: e.clientY + scrollY };
		let client = { x: e.clientX, y: e.clientY };
		const follow = () => {
			const x = client.x + scrollX - from.x, y = client.y + scrollY - from.y;
			if (!held && Math.hypot(x, y) < 5) return;
			const at = { x: cells[start].x + x, y: cells[start].y + y };
			const to = cells.reduce((best, c, i) => (Math.hypot(c.x - at.x, c.y - at.y) < Math.hypot(cells[best].x - at.x, cells[best].y - at.y) ? i : best), 0);
			held = { key, dx: at.x - cells[to].x, dy: at.y - cells[to].y };
			move(key, to);
		};
		const drag = (m: PointerEvent) => {
			client = { x: m.clientX, y: m.clientY };
			follow();
		};
		// Changing places re-inserts the photo into the page and loses pointer capture, so follow the pointer on the whole window
		const over = new AbortController(), { signal } = over;
		const drop = () => {
			held = null;
			over.abort();
		};
		addEventListener('pointermove', drag, { signal });
		addEventListener('scroll', follow, { passive: true, signal });
		addEventListener('pointerup', drop, { signal });
		addEventListener('pointercancel', drop, { signal });
	}

	function nudge(e: KeyboardEvent & { currentTarget: HTMLElement }, p: Print, i: number) {
		const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
		if (!step) return;
		e.preventDefault();
		const button = e.currentTarget;
		move(p.key, i + step);
		requestAnimationFrame(() => button.focus());
	}

	/** Enter finishes one caption and moves on to the next */
	function next(e: KeyboardEvent & { currentTarget: HTMLElement }, i: number) {
		if (e.key !== 'Enter' || e.isComposing) return;
		e.preventDefault();
		tray?.querySelectorAll<HTMLElement>('input.caption')[i + 1]?.focus();
	}
</script>

<ul class="tray" bind:this={tray}>
	{#each photos as p, i (p.key)}
		<li class={{ held: held?.key === p.key }} animate:flip={{ duration: held?.key === p.key ? 0 : 240 }}>
			<div class="card" style:--tilt="{[-1.4, 0.9, -0.6, 1.2, -1, 0.7][p.key % 6]}deg" style:translate={held?.key === p.key ? `${held.dx}px ${held.dy}px` : undefined}>
				<button
					class={['print', p.state]}
					type="button"
					aria-label={p.state === 'failed' ? `第 ${i + 1} 張沒有傳成，再傳一次` : `第 ${i + 1} 張${p.caption ? `，${p.caption}` : ''}。拖動或按左右鍵換順序`}
					onpointerdown={(e) => grab(e, p.key)}
					onkeydown={(e) => nudge(e, p, i)}
					onclick={() => p.state === 'failed' && again(p)}
				>
					{#if p.url && p.state !== 'failed'}
						<img src={p.url} alt="" draggable="false" decoding="async" {@attach loaded(() => p.state === 'ready' && p.url.startsWith('blob:') && setTimeout(() => (URL.revokeObjectURL(p.url), (p.url = `/media/${smallOf(p.file)}`)), 900))} style:opacity={0.1 + 0.9 * p.sent} style:filter={p.state === 'ready' ? undefined : `blur(${(6 - 4 * p.sent).toFixed(1)}px) saturate(${(0.2 + 0.6 * p.sent).toFixed(2)})`} />
					{/if}
					{#if p.state === 'failed'}<Sketch name="redo" />{/if}
				</button>
				<input class="pencil-field caption" bind:value={p.caption} maxlength="200" autocomplete="off" aria-label="第 {i + 1} 張的說明" onkeydown={(e) => next(e, i)} />
				<button class="away named" type="button" aria-label="拿掉第 {i + 1} 張" data-name="拿掉" onclick={() => remove(i)}><Sketch name="cross" /></button>
			</div>
		</li>
	{/each}
	<li class="last">
		<label class="empty named" data-name="放相片">
			<input class="visually-hidden" type="file" accept="image/*" multiple aria-label="放相片，可以一次選很多張" onchange={choose} />
			<Sketch name="camera" />
		</label>
		{#if gone}
			<button class="put-back named" type="button" aria-label="把剛才拿掉的那張放回去" data-name="放回去" onclick={putBack}><Sketch name="undo" /></button>
		{/if}
	</li>
</ul>

<style>
	.tray {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
		gap: 1.6rem 1.4rem;
		margin: 1.8rem 0 1rem;
		padding: 0;
		list-style: none;
	}
	.held {
		position: relative;
		z-index: 2;
	}
	.card {
		position: relative;
		padding: 9px 9px 7px;
		background: #fffdf9;
		box-shadow: 1px 3px 9px -3px rgb(45 32 20 / 0.36);
		transform: rotate(var(--tilt));
		transition:
			transform 240ms var(--ease-out),
			box-shadow 240ms ease;
	}
	.held .card {
		box-shadow: 6px 16px 24px -8px rgb(45 32 20 / 0.42);
		transform: rotate(0deg) scale(1.03);
	}
	.print,
	.empty {
		display: grid;
		place-items: center;
		width: 100%;
		aspect-ratio: 4 / 3;
		padding: 0;
		overflow: hidden;
		border: 0;
		background: linear-gradient(160deg, #d8d2c2, #bfb8a6);
		font-size: 1.3rem;
	}
	.print {
		cursor: grab;
		touch-action: none;
	}
	.held .print {
		cursor: grabbing;
	}
	/* Light-struck film, the same as when a reshoot of the desk fails */
	.print.failed {
		background: linear-gradient(115deg, #6f665b 20%, #c9b59a 46%, #e9dcc4 54%, #6f665b 80%);
		cursor: pointer;
	}
	.print > :global(*) {
		grid-area: 1 / 1;
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition:
			opacity 700ms ease,
			filter 700ms ease;
	}
	.caption {
		margin: 0.35rem 0 0;
		padding: 0.1rem 0.1rem 0.15rem;
		border-bottom-width: 1px;
		border-bottom-color: var(--graphite-faint);
		font-size: var(--step--1);
	}
	.caption:focus-visible {
		padding-bottom: calc(0.15rem - 1px);
		border-bottom-width: 2px;
	}
	/* A cross on a small slip: shows only when the photo is hovered or reached with the keyboard */
	.away {
		position: absolute;
		top: -10px;
		right: -8px;
		padding: 5px;
		border: 0;
		background: var(--paper);
		box-shadow: var(--shadow-paper);
		font-size: 0.72rem;
		cursor: pointer;
		opacity: 0;
		transition: opacity 160ms ease;
	}
	.card:hover .away,
	.card:focus-within .away {
		opacity: 1;
	}
	.held .away {
		opacity: 0;
	}
	@media (hover: none) {
		.away {
			opacity: 1;
		}
	}
	.last {
		position: relative;
		display: grid;
		align-content: start;
		justify-items: center;
		gap: 0.4rem;
	}
	.empty {
		box-sizing: content-box;
		width: calc(100% - 18px);
		overflow: visible;
		border: 9px solid #fffdf9;
		border-bottom-width: 41px; /* As tall as the photos with a caption below */
		box-shadow: 1px 3px 9px -3px rgb(45 32 20 / 0.36);
		cursor: pointer;
		transform: rotate(1.2deg);
		transition: transform 220ms var(--ease-out);
	}
	.empty:hover {
		transform: rotate(1.2deg) translateY(-3px);
	}
	.empty::after {
		top: calc(100% + 4px);
	}
	.empty:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 3px;
	}
	.empty:has(:focus-visible)::after {
		opacity: 1;
	}
	.put-back {
		padding: 0.5rem;
		border: 0;
		background: none;
		cursor: pointer;
	}
</style>

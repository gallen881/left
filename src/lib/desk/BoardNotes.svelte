<script lang="ts">
	// The notes on the board. They are not rendered into the photo (people keep adding and moving them);
	// they are a layer of page elements, fitted to the four corners of the cork in the photo with a perspective matrix.
	import { STICKERS, type StickerName } from './notes';
	import Pin from './Pin.svelte';
	import Sticker from './Sticker.svelte';
	import { everyFrame, keepsStill } from './sweep.svelte';
	import type { Note } from './types';

	let {
		notes,
		boardSize,
		transform,
		unit = 10,
		mode = 'full',
		blur = 0,
		lit = false,
		light = null,
		tint = '#ffffff',
		turning = false,
		cork = '#c39a6b',
		toBoard = null,
		landed = null,
		near = null,
		tape = null,
		sweeps = false,
		edge,
		onmoved,
		onopen
	}: {
		/** n: the order in which notes were moved in this browser; higher means closer to the top */
		notes: (Note & { n?: number })[];
		boardSize: [number, number];
		transform: string;
		/** Pixels per cm on the flat board */
		unit?: number;
		mode?: 'full' | 'mini';
		/** In the whole view, notes need the same depth-of-field blur as the board */
		blur?: number;
		lit?: boolean;
		/** The light map of the cork: laid over the notes (soft-light), it makes the window light and the shadow of its frame fall on the paper */
		light?: string | null;
		/** The colour of white paper under this light, multiplied onto the notes; white in the morning, darker at night */
		tint?: string;
		/** The time of day is changing: the notes follow as slowly as the photo */
		turning?: boolean;
		/** The colour of the cork: what shows below a note's lifted corner */
		cork?: string;
		/** Close-up only: turns window coordinates into cm on the cork. Notes can only be picked up when this is given */
		toBoard?: ((clientX: number, clientY: number) => [number, number]) | null;
		/** The note that was just put up */
		landed?: number | null;
		/** The note being looked at up close */
		near?: number | null;
		/** The colour of the owner's washi tape */
		tape?: string | null;
		/** The board is larger than the screen, so a finger on a note slides the board; it picks the note up by resting on it for a moment */
		sweeps?: boolean;
		/** A note is being carried here: slides the board along at the edge of the screen, and returns whether it moved */
		edge?: (clientX: number, clientY: number, seconds: number) => boolean;
		/** settled: it was let go, so save right away; not yet while it is being moved step by step with the keyboard */
		onmoved?: (id: number, x: number, y: number, settled: boolean) => void;
		onopen?: (id: number) => void;
	} = $props();

	let pinned = $state<number | null>(null); // The note just put down, whose pin is being pressed back in
	let held = $state<{ id: number; dx: number; dy: number; x: number; y: number } | null>(null);
	let press: { id: number; clientX: number; clientY: number; dx: number; dy: number } | null = null;
	let resting: ReturnType<typeof setTimeout> | undefined;
	let finger = { x: 0, y: 0 };
	let dragged = false; // The browser sends a click after a drag ends; that one does not count

	function within(el: HTMLElement, x: number, y: number) {
		const round = (v: number) => Math.round(v * 10) / 10;
		return {
			x: round(Math.min(boardSize[0] - el.offsetWidth / unit, Math.max(0, x))),
			y: round(Math.min(boardSize[1] - el.offsetHeight / unit, Math.max(0, y)))
		};
	}

	function grab(e: PointerEvent, n: Note) {
		if (!toBoard || e.button !== 0) return;
		dragged = false;
		const [x, y] = toBoard(e.clientX, e.clientY);
		press = { id: n.id, clientX: e.clientX, clientY: e.clientY, dx: x - n.x, dy: y - n.y };
		const el = e.currentTarget as HTMLElement;
		finger = { x: e.clientX, y: e.clientY };
		clearTimeout(resting);
		if (sweeps && e.pointerType === 'touch') {
			resting = setTimeout(() => {
				if (press?.id !== n.id) return;
				dragged = true;
				held = { id: n.id, dx: press.dx, dy: press.dy, x: n.x, y: n.y };
				navigator.vibrate?.(12);
			}, 300);
		} else el.setPointerCapture(e.pointerId);
	}

	// Carried to the edge of the screen, the board slides on below the finger
	const carrying = $derived(sweeps && held !== null);
	$effect(() => {
		if (!carrying) return;
		return everyFrame((seconds) => {
			if (!held || !toBoard || !edge?.(finger.x, finger.y, seconds)) return;
			const el = plane?.querySelector<HTMLElement>(`[data-note="${held.id}"]`);
			const [x, y] = toBoard(finger.x, finger.y);
			if (el) held = { ...held, ...within(el, x - held.dx, y - held.dy) };
		});
	});
	let plane = $state<HTMLElement>();

	function drag(e: PointerEvent, n: Note) {
		finger = { x: e.clientX, y: e.clientY };
		if (!toBoard || press?.id !== n.id) return;
		// A slight tremble is not a drag: it means looking closer
		if (!held && Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) < 5) return;
		// The finger moved on before the note came off the board: it is sliding the board
		if (!held && sweeps && e.pointerType === 'touch') return void (press = null);
		dragged = true;
		const [x, y] = toBoard(e.clientX, e.clientY);
		held = { id: n.id, dx: press.dx, dy: press.dy, ...within(e.currentTarget as HTMLElement, x - press.dx, y - press.dy) };
	}

	function drop(n: Note) {
		clearTimeout(resting);
		press = null;
		if (!held) return;
		const { x, y } = held;
		held = null;
		pinned = n.id;
		if (x !== n.x || y !== n.y) onmoved?.(n.id, x, y, true);
	}

	function nudge(e: KeyboardEvent, n: Note) {
		const step = e.shiftKey ? 5 : 1;
		const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
		if (!toBoard || !by) return;
		e.preventDefault();
		const p = within(e.currentTarget as HTMLElement, n.x + by[0], n.y + by[1]);
		onmoved?.(n.id, p.x, p.y, false);
	}

	/** When there is more text than paper, the last line fades out: look closer to read it all */
	function fade(el: HTMLElement) {
		const look = () => el.classList.toggle('cut', el.scrollHeight > el.clientHeight + 3);
		look();
		// The handwriting arrives after the page and takes up a different amount of room
		document.fonts?.addEventListener('loadingdone', look);
		return () => document.fonts?.removeEventListener('loadingdone', look);
	}

	const describe = (n: Note) =>
		n.kind === 'sticker'
			? `${STICKERS[(n.payload as { sticker?: StickerName } | null)?.sticker ?? 'star'] ?? ''}貼紙`
			: `${n.authorName}的${{ text: '便條紙', doodle: '塗鴉', image: '相片' }[n.kind]}${n.excerpt ? `：${n.excerpt}` : ''}`;

	// In cm: the width is fixed and the height follows the content (12 to 19 cm for text notes); stickers are always the same square
	const size = (n: Note) => (n.kind === 'sticker' ? [9, 9] : n.kind === 'image' ? [11, 0] : [14, 0]);
</script>

<div
	class={["plane", mode, { lit, sweeps, turning }]}
	bind:this={plane}
	{@attach keepsStill(() => held !== null)}
	style:width="{boardSize[0] * unit}px"
	style:height="{boardSize[1] * unit}px"
	style:transform
	style:--blur="{blur}px"
	style:--cork={cork}
	style:--tint={tint}
	style:--lum={(0.3 * parseInt(tint.slice(1, 3), 16) + 0.6 * parseInt(tint.slice(3, 5), 16) + 0.1 * parseInt(tint.slice(5), 16)) / 255}
	aria-hidden={mode === 'mini' ? 'true' : undefined}
>
	{#if mode === 'full' && notes.length === 0}
		<div class="note empty" style:left="{boardSize[0] * unit * 0.5 - 75}px" style:top="{boardSize[1] * unit * 0.5 - 75}px">
			<span class="pin"><Pin /></span>
			<p>布告欄還是空的。</p>
		</div>
	{/if}
	<ul class="notes" aria-label={mode === 'full' ? '布告欄上的便條紙' : undefined}>
		{#each notes as n (n.id)}
			{const [w, h] = $derived(size(n))}
			{const at = $derived(held?.id === n.id ? held : n)}
			<li
				class={['note', n.kind, { movable: toBoard, held: held?.id === n.id, pinned: pinned === n.id, landed: landed === n.id, near: near === n.id, long: n.excerpt.length > 34 }]}
				onanimationend={() => (pinned = null)}
				style:left="{at.x * unit}px"
				style:top="{at.y * unit}px"
				style:width="{w * unit}px"
				style:height={h ? `${h * unit}px` : undefined}
				style:--wait="{(n.id % 7) * 50}ms"
				style:--rot="{n.rotation}deg"
				style:--paper={n.color}
				style:z-index={held?.id === n.id ? 9999 : n.n}
			>
				{#if n.kind !== 'sticker'}
					<span class="pin"><Pin n={n.id} tape={n.isOwner ? tape : null} /></span>
				{/if}
				{#if n.kind === 'text'}
					<div class="words article-hand" {@attach fade}>{@html n.html}</div>
				{:else if n.kind === 'doodle'}
					{const p = $derived(n.payload as { viewBox?: string; paths?: string[] } | null)}
					<svg class="doodle" viewBox={p?.viewBox ?? '0 0 100 100'} role="img" aria-label={n.excerpt ? `塗鴉：${n.excerpt}` : '手繪塗鴉'}>
						{#each p?.paths ?? [] as d}<path {d} />{/each}
					</svg>
					{#if n.excerpt}<p class="caption article-hand">{n.excerpt}</p>{/if}
				{:else if n.kind === 'sticker'}
					<Sticker name={String((n.payload as { sticker?: string } | null)?.sticker ?? '')} />
				{:else if n.kind === 'image'}
					<img src="/media/{(n.payload as { file?: string } | null)?.file}" alt={n.excerpt || '便條紙上的圖片'} loading="lazy" />
					{#if n.excerpt}<p class="caption article-hand">{n.excerpt}</p>{/if}
				{/if}
				{#if n.kind !== 'sticker'}
					<p class="by">
						<span class="name article-hand">— {n.authorName}{#if n.isOwner}<span class="visually-hidden">（主人）</span>{/if}</span>
						{#if n.isDemo}<span class="demo-stamp">示範</span>{/if}
					</p>
				{:else if n.isDemo}
					<span class="visually-hidden">（示範）</span>
				{/if}
				{#if light && n.kind !== 'sticker'}
					<span
						class="light"
						aria-hidden="true"
						style:background-image="url({light})"
						style:background-size="{boardSize[0] * unit}px {boardSize[1] * unit}px"
						style:background-position="{-at.x * unit}px {-at.y * unit}px"
					></span>
				{/if}
				{#if (tint !== '#ffffff' || turning) && n.kind !== 'sticker'}<span class="dim" aria-hidden="true"></span>{/if}
				{#if toBoard}
					<!-- Covers the whole note: click to look closer, drag or use the arrow keys to move it. Links can only be clicked up close -->
					<button
						class="hold"
						type="button"
						data-note={n.id}
						aria-label="拿近看，{describe(n)}"
						aria-expanded={near === n.id}
						onpointerdown={(e) => grab(e, n)}
						onpointermove={(e) => drag(e, n)}
						onpointerup={() => drop(n)}
						onpointercancel={() => (clearTimeout(resting), (press = held = null))}
						oncontextmenu={(e) => sweeps && e.preventDefault()}
						onkeydown={(e) => nudge(e, n)}
						onclick={(e) => {
							e.stopPropagation();
							if (dragged && e.detail) dragged = false;
							else onopen?.(n.id);
						}}
					></button>
				{/if}
			</li>
		{/each}
	</ul>
</div>

<style>
	@property --curl {
		syntax: '<length>';
		inherits: true;
		initial-value: 0px;
	}
	.plane {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
		transition: opacity 600ms ease;
	}
	.plane.mini {
		filter: blur(var(--blur)) brightness(0.94);
		pointer-events: none;
		transition:
			filter 180ms ease,
			opacity 600ms ease;
	}
	.plane.mini.lit {
		filter: blur(var(--blur)) brightness(1.04);
	}
	.notes {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.note {
		position: absolute;
		display: flex;
		flex-direction: column;
		padding: 22px 12px 8px;
		transform: rotate(var(--rot, 0deg));
		background-color: var(--paper);
		/* Paper fibres, plus the shadow of a slightly lifted lower edge */
		background-image:
			linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 40%, rgb(60 40 20 / 0.07)),
			url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='f'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .3 0 0 0 0 .24 0 0 0 0 .18 0 0 0 .09 0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23f)'/%3E%3C/svg%3E");
		box-shadow:
			1px 1px 1px rgb(45 32 20 / 0.18),
			4px 6px 9px -2px rgb(45 32 20 / 0.32);
		color: var(--graphite);
		/* The handwriting has thin strokes and small characters, so it is written larger than the usual font would be */
		font-size: 16px;
		line-height: 1.5;
	}
	/* Longer texts are written a little smaller */
	.long .words {
		font-size: 14px;
		line-height: 1.4;
	}
	/* One lifted corner: this note can be picked up. The corner is cut out in the background without a filter, so many notes do not slow things down */
	.note.movable:not(.sticker) {
		--curl: 17px;
		background-color: transparent;
		background-image:
			linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 40%, rgb(60 40 20 / 0.07)),
			linear-gradient(var(--paper), var(--paper));
		mask: none;
		transition:
			--curl 220ms var(--ease-out),
			translate 160ms var(--ease-out),
			box-shadow 160ms ease;
	}
	.note.movable:not(.sticker)::after {
		content: '';
		position: absolute;
		right: 0;
		bottom: 0;
		width: var(--curl);
		height: var(--curl);
		/* Upper left: the back of the paper folded over; lower right: the cork that shows, with the corner's shadow */
		background: linear-gradient(135deg, color-mix(in srgb, var(--paper) 78%, #2d2014), color-mix(in srgb, var(--paper) 55%, white) 49%, color-mix(in srgb, var(--cork) 24%, rgb(45 26 8 / 0.62)) 51%, color-mix(in srgb, var(--cork) 52%, rgb(45 26 8 / 0.9)) 100%);
	}
	/* Leave room for the lifted corner */
	.note.movable .by {
		margin-right: 18px;
	}
	.note.movable.image {
		--curl: 13px;
	}
	.note.movable.image .by {
		margin-right: 8px;
	}
	.note.movable:not(.sticker):is(:hover, :focus-within) {
		--curl: 26px;
	}
	.note.movable.held {
		translate: 0 -4px;
		box-shadow:
			1px 2px 2px rgb(45 32 20 / 0.16),
			10px 16px 18px -2px rgb(45 32 20 / 0.36);
	}
	.note.sticker.movable.held {
		box-shadow: none;
	}
	.hold {
		position: absolute;
		inset: 0;
		padding: 0;
		border: 0;
		background: none;
		cursor: grab;
		touch-action: none;
	}
	/* On a phone the finger slides the board first; resting on a note picks it up, instead of selecting its text */
	.sweeps .hold {
		touch-action: pan-x pan-y pinch-zoom;
		-webkit-touch-callout: none;
		user-select: none;
		-webkit-user-select: none;
	}
	.held .hold {
		cursor: grabbing;
	}
	/* The note held in the hand: its copy on the board fades back */
	.near {
		opacity: 0.55;
	}
	/* Just put up: it drops onto the board from close by, and the pin goes in last */
	.landed {
		animation: land 620ms var(--ease-out) both;
	}
	.landed .pin {
		animation: press-in 320ms 520ms var(--ease-out) both;
	}
	@keyframes land {
		from {
			opacity: 0;
			scale: 2.1;
			translate: 60px 40px;
		}
		40% {
			opacity: 1;
		}
	}
	/* The pin loosens when picked up, and is pressed back when put down */
	.held .pin {
		translate: 2px -7px;
	}
	.pinned .pin {
		animation: press-in 320ms var(--ease-out);
	}
	@keyframes press-in {
		from {
			translate: 2px -9px;
			scale: 1.25;
		}
		55% {
			translate: 0 1px;
			scale: 0.88;
		}
	}
	.pin {
		transition: translate 160ms var(--ease-out);
		position: absolute;
		top: 2px;
		left: 50%;
		width: 20px;
		height: 20px;
		margin-left: -10px;
	}
	.note.text,
	.note.doodle {
		min-height: 120px;
		max-height: 190px;
	}
	.words {
		flex: 1;
		min-height: 0;
		overflow: hidden;
		text-wrap: pretty;
		overflow-wrap: anywhere;
	}
	.words:global(.cut) {
		mask-image: linear-gradient(180deg, currentColor calc(100% - 26px), transparent);
	}
	.name {
		min-width: 0;
		color: var(--graphite);
		font-size: 14px;
		line-height: 1.2;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.light {
		position: absolute;
		inset: 0;
		mix-blend-mode: soft-light;
		pointer-events: none;
	}
	/* The whole sheet darkens and changes colour with the room. Stickers are not square, so only their brightness changes */
	.dim {
		position: absolute;
		inset: 0;
		background: var(--tint);
		mix-blend-mode: multiply;
		pointer-events: none;
	}
	@property --tint {
		syntax: '<color>';
		inherits: true;
		initial-value: #ffffff;
	}
	@property --lum {
		syntax: '<number>';
		inherits: true;
		initial-value: 1;
	}
	.plane:is(.mini, .full).turning {
		transition:
			--tint var(--turn) ease-in-out,
			--lum var(--turn) ease-in-out;
	}
	.note.sticker {
		filter: brightness(var(--lum));
	}
	.words :global(p) {
		margin: 0 0 0.35em;
	}
	.words :global(ul) {
		margin: 0;
		padding-left: 1.1em;
	}
	.words :global(blockquote) {
		margin: 0 0 0.4em;
		color: var(--graphite-soft);
	}
	.doodle {
		flex: 1;
		min-height: 0;
		width: 100%;
		fill: none;
		stroke: var(--graphite);
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.caption {
		text-wrap: pretty;
		margin: 2px 0 0;
		font-size: 14px;
		line-height: 1.3;
	}
	.by {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 4px;
		margin: 2px 0 0;
		color: var(--graphite-soft);
		font-size: 12px;
		line-height: 1.4;
	}
	.by .demo-stamp {
		font-size: 11px;
	}
	.sticker {
		padding: 0;
		background: none;
		box-shadow: none;
	}
	.image {
		padding: 9px 9px 6px;
	}
	.image .pin {
		top: -6px;
	}
	.image img {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.08);
	}
	.empty {
		width: 150px;
		height: 150px;
		align-items: center;
		justify-content: center;
		--paper: #f6f2ea;
		text-align: center;
	}
</style>

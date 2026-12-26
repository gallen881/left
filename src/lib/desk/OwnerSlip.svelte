<script lang="ts">
	// Only the owner sees this, in the top left corner. With a tool in hand, pressing it means done (the tape is pressed flat, the brush sweeps over, the switch is pushed),
	// and the bent arrow puts everything back as it was; while a new photo is being taken it is an instant photo.
	import Sketch from '../Sketch.svelte';
	import Polaroid from './Polaroid.svelte';
	import type { PhotoStatus } from './types';

	let {
		photo,
		src,
		arrived,
		tool,
		changed,
		tape,
		color,
		saving,
		trouble,
		onsave,
		oncancel,
		onretake
	}: {
		/** Absent while the drawer is locked */
		photo: PhotoStatus | null;
		/** The current photo, for the developing picture */
		src: string;
		/** Just finished */
		arrived: boolean;
		/** What is in the hand */
		tool: 'tape' | 'decor' | 'paint' | 'light' | null;
		changed: boolean;
		tape: string;
		/** The colour now on the brush */
		color: string;
		saving: boolean;
		trouble: string;
		onsave: () => void;
		oncancel: () => void;
		onretake: () => void;
	} = $props();

	const done = $derived(tool && { tape: ['放下膠帶', '貼好了'], decor: ['蓋上盒子', '擺好了'], paint: ['放下刷子', '刷好了'], light: ['放下燈泡', '就用這道光'] }[tool][+changed]);
	// Decorations are fixed with tape too
	const taped = $derived(tool === 'tape' || tool === 'decor');
</script>

<div class="slip">
	{#if tool}
		<button class={['named', tool, { strip: taped, pressed: saving }]} type="button" aria-label={changed ? `${done}，存檔並重新拍照` : done} aria-busy={saving} data-name={done} disabled={saving} onclick={onsave} style:--tape={tape} style:--wet={color}>
			{#if taped}
				<span class="film"><Sketch name="tick" /></span>
				<span class="peel"></span>
			{:else if tool === 'paint'}
				<!-- A stroke of the brush: the tick is written in the wet paint -->
				<svg class="swipe" viewBox="0 0 140 52" aria-hidden="true">
					<path class="wet" d="M8 15 C24 8 40 11 58 8.6 C80 6 104 8 126 6.4 C131 9 128 11.6 134 13.4 C130 16.4 136 19 131 22 C137 25 131 28 134.4 31.4 C129 34 132 38 124 39.6 C100 42 74 40 50 44 C34 46 20 43.6 9 45 C5 41 8.6 38 4.4 35 C8 31.4 3 28.6 6.4 25 C3 21 8.4 18.6 8 15 Z" />
					<path class="hair" d="M12 20 C40 14 84 16 126 12 M10 31 C44 26 90 29 128 24 M14 39 C46 35 88 37 122 33" />
				</svg>
				<span class="on"><Sketch name="tick" /></span>
			{:else}
				<!-- The switch on the wall -->
				<span class="rocker"><Sketch name="tick" /></span>
			{/if}
		</button>
		{#if changed}
			<button class="tag-button named back" type="button" aria-label={taped ? '全部放回原位' : '全部換回原來的樣子'} data-name={taped ? '放回原位' : '原來的樣子'} disabled={saving} onclick={oncancel}><Sketch name="undo" /></button>
		{/if}
	{:else if photo && (arrived || photo.state !== 'fresh')}
		<Polaroid {photo} {src} {arrived} {onretake} />
	{/if}
	{#if trouble}<p class="tag-note" role="alert">{trouble}</p>{/if}
	<p class="visually-hidden" role="status">{arrived ? '新照片拍好了' : photo?.state === 'shooting' ? '正在重新拍照' : ''}</p>
</div>

<style>
	.slip {
		position: absolute;
		top: calc(clamp(16px, 3vh, 32px) + env(safe-area-inset-top));
		left: calc(clamp(16px, 3vw, 40px) + env(safe-area-inset-left));
		z-index: 10;
		display: flex;
		align-items: center;
		gap: 14px;
		max-width: min(26rem, 100% - 2 * clamp(16px, 3vw, 40px));
		flex-wrap: wrap;
	}
	/* A piece of tape: the left side already sticks, the right side is lifted, waiting to be pressed */
	.strip {
		position: relative;
		width: 128px;
		height: 48px;
		padding: 5px 0;
		border: 0;
		background: none;
		cursor: pointer;
		filter: drop-shadow(0 2px 3px rgb(45 32 20 / 0.24));
		transform: rotate(-2deg);
	}
	.film {
		display: grid;
		place-items: center;
		height: 100%;
		padding-right: 18px;
		background:
			repeating-linear-gradient(90deg, rgb(255 255 255 / 0.09) 0 1px, transparent 1px 5px),
			linear-gradient(180deg, rgb(255 255 255 / 0.2), transparent 40%, rgb(45 32 20 / 0.08)),
			var(--tape);
		/* The torn edge */
		clip-path: polygon(3% 0, 0 12%, 3% 25%, 0.5% 38%, 3.5% 50%, 0 64%, 3% 77%, 0.5% 90%, 3% 100%, var(--stuck, 80%) 100%, var(--stuck, 80%) 0);
		transition: clip-path 200ms var(--ease-out);
	}
	/* The lifted end: its back shows, with a shadow below */
	.peel {
		position: absolute;
		top: 0;
		right: 6px;
		width: 24px;
		height: 38px;
		background: linear-gradient(90deg, color-mix(in srgb, var(--tape) 82%, #2d2014), color-mix(in srgb, var(--tape) 55%, white) 45%, color-mix(in srgb, var(--tape) 80%, white));
		border-radius: 0 9px 7px 0 / 0 20px 16px 0;
		box-shadow: 3px 7px 7px -2px rgb(45 32 20 / 0.42);
		transform-origin: 0 50%;
		transform: skewY(-7deg);
		transition:
			transform 200ms var(--ease-out),
			box-shadow 200ms ease;
	}
	.strip:hover .peel {
		transform: skewY(-3deg) translateY(2px);
		box-shadow: 2px 4px 5px -2px rgb(45 32 20 / 0.36);
	}
	.strip:active .peel,
	.strip.pressed .peel {
		transform: translateY(5px);
		border-radius: 0;
		box-shadow: none;
	}
	.paint {
		position: relative;
		width: 140px;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
		transform: rotate(-2deg);
	}
	.swipe {
		display: block;
		width: 100%;
		filter: drop-shadow(0 2px 2px rgb(45 32 20 / 0.28));
		transition: scale 200ms var(--ease-out);
		transform-origin: 0 50%;
	}
	.paint:hover .swipe {
		scale: 1.05 1;
	}
	.wet {
		fill: var(--wet);
		stroke: rgb(45 32 20 / 0.22);
		stroke-width: 0.8;
		transition: fill 200ms ease;
	}
	.hair {
		fill: none;
		stroke: color-mix(in srgb, var(--wet) 70%, white);
		stroke-width: 1.4;
		stroke-linecap: round;
		opacity: 0.6;
	}
	/* The paint may be very dark or very light, so the tick is written on a small slip of paper */
	.on {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	.on :global(svg) {
		width: 2.1em;
		height: 1.9em;
		padding: 0.15em 0.25em;
		background: var(--paper);
		box-shadow: 1px 2px 4px -1px rgb(45 32 20 / 0.4);
		transform: rotate(3deg);
	}
	.light {
		width: 58px;
		height: 74px;
		padding: 9px 11px;
		border: 0;
		background: linear-gradient(170deg, #fffdf8, #ece5d8);
		box-shadow: var(--shadow-paper), inset 0 0 0 1px rgb(45 32 20 / 0.1);
		border-radius: 4px;
		cursor: pointer;
		transform: rotate(-1deg);
	}
	/* Lifted until pressed; on hover it is almost down */
	.rocker {
		display: grid;
		place-items: center;
		height: 100%;
		border-radius: 3px;
		background: linear-gradient(180deg, #fffefb 0 48%, #e2dacb 52%, #d6cdbc);
		box-shadow: 0 3px 4px -1px rgb(45 32 20 / 0.4), inset 0 0 0 1px rgb(45 32 20 / 0.14);
		transition: background 200ms ease, box-shadow 200ms ease;
	}
	.light:hover .rocker {
		box-shadow: 0 1px 2px rgb(45 32 20 / 0.4), inset 0 0 0 1px rgb(45 32 20 / 0.14);
	}
	.light:active .rocker,
	.light.pressed .rocker {
		background: linear-gradient(180deg, #d6cdbc, #e2dacb 48%, #fffefb 52%);
		box-shadow: inset 0 2px 4px rgb(45 32 20 / 0.24);
	}
	.back {
		padding: 0.5rem 0.65rem;
	}
	.back :global(svg) {
		width: 1.6em;
		height: 1.6em;
	}
</style>

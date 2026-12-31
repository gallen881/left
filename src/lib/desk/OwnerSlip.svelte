<script lang="ts">
	// Only the owner sees this, in the top corners. With a tool in hand, the tag on the left puts it down, and everything back as it was.
	// Once something has changed, the right corner says done (the tape is pressed flat, the brush sweeps over, the switch is pushed),
	// and that is also where the instant photo of the desk comes out and develops.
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

	const done = $derived(tool && { tape: '貼好了', decor: '擺好了', paint: '刷好了', light: '就用這道光' }[tool]);
	const leave = $derived(tool && (changed ? { tape: '放回原位', decor: '放回原位', paint: '原來的樣子', light: '原來的樣子' } : { tape: '放下膠帶', decor: '蓋上盒子', paint: '放下刷子', light: '放下燈泡' })[tool]);
	// Decorations are fixed with tape too
	const taped = $derived(tool === 'tape' || tool === 'decor');
</script>

{#if tool}
	<div class="corner left">
		<button class="tag-button" type="button" disabled={saving} onclick={oncancel}>
			{#if changed}<Sketch name="undo" />{:else}<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M18 8.2 C14 7.6 9 8.4 3 8" /><path d="M7.4 3.6 L2.6 8 L7.2 12.6" /></svg>{/if}
			{#if changed}<span class="visually-hidden">{taped ? '全部' : '全部換回'}</span>{/if}{leave}
		</button>
	</div>
{/if}
<div class={['corner right', { doing: tool }]}>
	{#if tool && changed}
		<button class={[tool, { strip: taped, pressed: saving }]} type="button" aria-label="{done}，存檔並重新拍照" aria-busy={saving} disabled={saving} onclick={onsave} style:--tape={tape} style:--wet={color}>
			{#if taped}
				<span class="film"><Sketch name="tick" /> {done}</span>
				<span class="peel"></span>
			{:else if tool === 'paint'}
				<!-- A stroke of the brush: the tick is written in the wet paint -->
				<svg class="swipe" viewBox="0 0 140 52" aria-hidden="true">
					<path class="wet" d="M8 15 C24 8 40 11 58 8.6 C80 6 104 8 126 6.4 C131 9 128 11.6 134 13.4 C130 16.4 136 19 131 22 C137 25 131 28 134.4 31.4 C129 34 132 38 124 39.6 C100 42 74 40 50 44 C34 46 20 43.6 9 45 C5 41 8.6 38 4.4 35 C8 31.4 3 28.6 6.4 25 C3 21 8.4 18.6 8 15 Z" />
					<path class="hair" d="M12 20 C40 14 84 16 126 12 M10 31 C44 26 90 29 128 24 M14 39 C46 35 88 37 122 33" />
				</svg>
				<span class="on"><span><Sketch name="tick" /> {done}</span></span>
			{:else}
				<!-- The switch on the wall -->
				<span class="rocker"></span> {done}
			{/if}
		</button>
	{:else if !tool && photo && (arrived || photo.state !== 'fresh')}
		<Polaroid {photo} {src} {arrived} {onretake} />
	{/if}
	{#if trouble}<p class="tag-note" role="alert">{trouble}</p>{/if}
	<p class="visually-hidden" role="status">{arrived ? '新照片拍好了' : photo?.state === 'shooting' ? '正在重新拍照' : ''}</p>
</div>

<style>
	.corner {
		position: absolute;
		top: calc(clamp(16px, 3vh, 32px) + env(safe-area-inset-top));
		z-index: 10;
	}
	/* In a low window a sheet reaches up to the corners: what ends the work stays on top of it */
	.corner.left,
	.doing {
		z-index: 21;
	}
	.left {
		left: calc(clamp(16px, 3vw, 40px) + env(safe-area-inset-left));
	}
	.right {
		right: calc(clamp(16px, 3vw, 40px) + env(safe-area-inset-right));
		display: grid;
		justify-items: end;
		gap: 12px;
		max-width: min(20rem, 56%);
	}
	/* A piece of tape: the left side already sticks, the right side is lifted, waiting to be pressed */
	.strip {
		position: relative;
		width: 158px;
		height: 50px;
		padding: 5px 0;
		border: 0;
		background: none;
		cursor: pointer;
		filter: drop-shadow(0 2px 3px rgb(45 32 20 / 0.24));
		transform: rotate(-2deg);
	}
	.film {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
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
		height: 40px;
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
		width: 164px;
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
	/* The paint may be very dark or very light, so the words are written on a small slip of paper */
	.on {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	.on > span {
		display: flex;
		align-items: center;
		gap: 0.3em;
		padding: 0 0.6em 0.05em 0.4em;
		background: var(--paper);
		box-shadow: 1px 2px 4px -1px rgb(45 32 20 / 0.4);
		transform: rotate(3deg);
	}
	.right button :global(svg:not(.swipe)) {
		width: 1.35em;
		height: 1.35em;
	}
	.light {
		display: flex;
		align-items: center;
		gap: 0.7em;
		height: 66px;
		padding: 9px 1em 9px 11px;
		border: 0;
		background: linear-gradient(170deg, #fffdf8, #ece5d8);
		box-shadow: var(--shadow-paper), inset 0 0 0 1px rgb(45 32 20 / 0.1);
		border-radius: 4px;
		cursor: pointer;
		transform: rotate(-1deg);
	}
	/* Lifted until pressed; on hover it is almost down */
	.rocker {
		width: 34px;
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
</style>

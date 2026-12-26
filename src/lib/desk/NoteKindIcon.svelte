<script lang="ts">
	// Small pictures of the four kinds of notes: text, doodle, photo, sticker. A drawing to choose from instead of an explanation.
	import type { NoteKind, StickerName } from './notes';
	import Sticker from './Sticker.svelte';

	let { kind, color, sticker }: { kind: NoteKind; color: string; sticker: StickerName } = $props();
</script>

{#if kind === 'sticker'}
	<span class="stuck"><Sticker name={sticker} /></span>
{:else}
	<svg viewBox="0 0 64 64" aria-hidden="true" style:--tilt="{{ text: -4, doodle: 3, image: -2 }[kind]}deg">
		{#if kind === 'image'}
			<path d="M11 5 H53 V59 H11 Z" fill="#fffdf9" />
			<path d="M15 9 H49 V43 H15 Z" fill="#c9d6dc" />
			<path d="M15 43 V34 L25 24 L34 34 L40 28 L49 37 V43 Z" fill="#7d9a78" />
			<path d="M37 18 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z" fill="#f0cf72" />
		{:else}
			<path d="M8 8 H56 V47 L47 56 H8 Z" fill={color} />
			<path d="M56 47 L47 56 L47.6 48.6 Z" fill="color-mix(in srgb, {color} 72%, #2d2014)" />
			{#if kind === 'text'}
				<path class="line" d="M16 21 C26 20 36 22 48 20.6" />
				<path class="line" d="M16 30 C24 31 38 29 46 30.4" />
				<path class="line" d="M16 39 C22 38 28 40 35 38.8" />
			{:else}
				<path class="line" d="M32 47 C32 40 31.6 36 32 30 M32 40 C27 35 21 36 19 40 C24 43 29 43 32 40 M32 36 C36 31 43 32 45 36 C40 40 35 39 32 36" />
				<path class="line" d="M32 29 C27 27 26 21 30 19 C31 14 38 15 37 20 C40 23 37 29 32 29 Z" />
			{/if}
		{/if}
	</svg>
{/if}

<style>
	svg,
	.stuck {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		rotate: var(--tilt, 0deg);
		filter: drop-shadow(1px 2px 2px rgb(45 32 20 / 0.28));
	}
	.stuck {
		padding: 9%;
		filter: none;
	}
	.line {
		fill: none;
		stroke: var(--graphite);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>

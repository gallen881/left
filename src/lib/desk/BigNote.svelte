<script lang="ts">
	// A note held up close: used while writing, while taking a closer look, and when the owner goes through the photos in the envelope.
	import type { Snippet } from 'svelte';
	import type { NoteKind } from './notes';
	import Pin from './Pin.svelte';
	import Rip from './Rip.svelte';

	let {
		kind,
		color,
		pin = true,
		n = 0,
		tape = null,
		tear = 'whole',
		children
	}: {
		kind: NoteKind;
		color: string;
		pin?: boolean;
		n?: number;
		/** The owner's washi tape; visitors use a pin */
		tape?: string | null;
		/** half: torn halfway, still time to change your mind; torn: both halves fall */
		tear?: 'whole' | 'half' | 'torn';
		children: Snippet;
	} = $props();
</script>

{#snippet paper(piece: string)}
	<div class={['paper', kind, piece]} style:--paper={color} aria-hidden={piece === 'right' ? 'true' : undefined}>
		{#if pin && kind !== 'sticker'}<span class="pin"><Pin {n} {tape} /></span>{/if}
		{@render children()}
		{#if tear === 'half'}
			<Rip />
		{/if}
	</div>
{/snippet}

<div class="hand">
	{#if tear === 'torn'}
		{@render paper('left')}
		{@render paper('right')}
	{:else}
		{@render paper('')}
	{/if}
</div>

<style>
	.hand {
		display: grid;
		margin: 0.4rem 0 1.2rem;
		transform: rotate(-1deg);
	}
	.paper {
		grid-area: 1 / 1;
		position: relative;
		min-width: 0;
		padding: 2.3rem 1.3rem 0.9rem;
		background: linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0) 40%, rgb(60 40 20 / 0.07)), var(--paper);
		box-shadow: 2px 4px 10px -4px rgb(45 32 20 / 0.3);
		transition: background-color 240ms ease;
	}
	.paper.image {
		padding: 0.9rem 0.9rem 0.8rem;
	}
	.paper.sticker {
		background: none;
		box-shadow: none;
		padding: 0.4rem;
	}
	.pin {
		position: absolute;
		top: 0.35rem;
		left: 50%;
		z-index: 1;
		width: 28px;
		margin-left: -14px;
	}
	.image .pin {
		top: -0.7rem;
	}
	.left {
		clip-path: polygon(0 0, 64% 0, 62% 11%, 65% 22%, 61% 35%, 64% 48%, 60% 61%, 63% 76%, 60% 88%, 62% 100%, 0 100%);
		animation: fall-left 460ms cubic-bezier(0.5, 0, 0.9, 0.6) both;
	}
	.right {
		clip-path: polygon(64% 0, 100% 0, 100% 100%, 62% 100%, 60% 88%, 63% 76%, 60% 61%, 64% 48%, 61% 35%, 65% 22%, 62% 11%);
		animation: fall-right 460ms cubic-bezier(0.5, 0, 0.9, 0.6) both;
	}
	@keyframes fall-left {
		to {
			opacity: 0;
			transform: translate(-18px, 150px) rotate(-9deg);
		}
	}
	@keyframes fall-right {
		to {
			opacity: 0;
			transform: translate(30px, 190px) rotate(13deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		@keyframes fall-left {
			to {
				opacity: 0;
			}
		}
		@keyframes fall-right {
			to {
				opacity: 0;
			}
		}
	}
</style>

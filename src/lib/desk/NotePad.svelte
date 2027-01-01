<script lang="ts">
	// The note pad hanging on the wall with a pencil clipped to it: take a sheet and write.
	// When a visitor's photo has been sent, it is seen sliding into the envelope here, to wait for the owner.
	import { page } from '$app/state';
	import { spaced } from '../site';
	import { PAPERS } from './notes';

	let { sent, onwrite }: { sent: boolean; onwrite: () => void } = $props();
	const under = [PAPERS[3], PAPERS[1], PAPERS[2], PAPERS[4]];
</script>

{#if sent}
	<div class="spot mail">
		<svg viewBox="0 0 150 150" aria-hidden="true">
			<path d="M15 82 L75 48 L135 82 V88 H15 Z" fill="#8f6f46" />
			<g class="print">
				<path d="M45 22 H105 V96 H45 Z" fill="#fffdf9" />
				<path d="M51 28 H99 V76 H51 Z" fill="#c9d6dc" />
				<path d="M51 76 V62 L66 48 L79 62 L87 54 L99 66 V76 Z" fill="#7d9a78" />
				<path d="M83 40 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z" fill="#f0cf72" />
			</g>
			<path d="M15 82 L75 116 L135 82 V142 H15 Z" fill="#cfa973" />
			<path d="M15 142 L64 110 M135 142 L86 110" fill="none" stroke="#a98655" stroke-width="1.6" />
		</svg>
		<div class="tag"><p class="tag-note" role="status">等{spaced(page.data.site.owner)}看過</p></div>
	</div>
{:else}
	<button id="note-pad" class="spot named" type="button" aria-label="寫一張便條紙" data-name="寫便條紙" onclick={onwrite}>
		<svg viewBox="0 0 150 150" aria-hidden="true">
			<defs>
				<linearGradient id="clip-steel" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color="#d9d6cf" />
					<stop offset="0.55" stop-color="#a19c93" />
					<stop offset="1" stop-color="#77726a" />
				</linearGradient>
			</defs>
			{#each under as p, i}
				<path d="M24 34 H124 V134 H24 Z" fill={p.color} transform="rotate({[5, -3.4, 2.6, -1.4][i]} 74 34)" stroke="rgb(45 32 20 / 0.14)" stroke-width="0.7" />
			{/each}
			<g class="top">
				<path class="page" d="M24 34 H124 V114 L104 134 H24 Z" fill={PAPERS[0].color} />
				<path class="curl" d="M124 114 L104 134 L105.6 117 Z" fill="color-mix(in srgb, {PAPERS[0].color} 74%, #2d2014)" />
				<path class="scribble" d="M38 66 C44 60 48 72 54 66 S64 60 69 67" />
			</g>
			<g class="pencil" transform="rotate(-42 70 68)">
				<path d="M70 68 L83 62.6 V73.4 Z" fill="#efdcb8" />
				<path d="M70 68 L75 65.9 V70.1 Z" fill="#34302c" />
				<path d="M83 62.6 H142 V73.4 H83 Z" fill="#d9a441" />
				<path d="M83 66 H142 V69.6 H83 Z" fill="#e8bd66" />
				<path d="M142 62.4 H150 V73.6 H142 Z" fill="#a19c93" />
				<path d="M150 62.8 H157 C160 64.6 160 71.4 157 73.2 H150 Z" fill="#c77a6c" />
			</g>
			<!-- A binder clip hanging on a nail -->
			<path d="M64 26 C58 4 90 4 84 26" fill="none" stroke="#8b867d" stroke-width="3.2" />
			<circle cx="74" cy="8.6" r="3.6" fill="#77726a" />
			<circle cx="72.9" cy="7.5" r="1.2" fill="#e9e6df" />
			<path d="M52 24 H96 L102 44 H46 Z" fill="url(#clip-steel)" />
			<path d="M46 44 H102 V47 H46 Z" fill="#5f5a52" />
		</svg>
	</button>
{/if}

<style>
	.spot {
		position: absolute;
		right: calc(clamp(12px, 1.6vw, 32px) + env(safe-area-inset-right));
		bottom: calc(clamp(14px, 3vh, 34px) + env(safe-area-inset-bottom));
		z-index: 10;
		width: clamp(96px, 8.4vw, 132px);
		padding: 0;
		border: 0;
		background: none;
		animation: hang-in 320ms var(--ease-out) both;
	}
	@keyframes hang-in {
		from {
			opacity: 0;
			translate: 0 8px;
		}
	}
	svg {
		display: block;
		width: 100%;
		overflow: visible;
		filter: drop-shadow(2px 3px 2px rgb(45 32 20 / 0.2)) drop-shadow(8px 14px 10px rgb(45 32 20 / 0.24));
	}
	button {
		cursor: pointer;
	}
	/* The name goes above: below is the edge of the screen */
	.named::after {
		top: auto;
		bottom: calc(100% + 4px);
	}
	.scribble {
		fill: none;
		stroke: var(--graphite);
		stroke-width: 2.2;
		stroke-linecap: round;
	}
	/* On hover, the top sheet is lifted a little and the pencil leaves the paper */
	.top {
		transform-origin: 74px 40px;
		transition: transform 260ms var(--ease-out);
	}
	.pencil {
		transition: translate 260ms var(--ease-out);
	}
	button:hover .top,
	button:focus-visible .top {
		transform: rotate(-3.5deg) scaleY(0.965);
	}
	button:hover .pencil,
	button:focus-visible .pencil {
		translate: 3px -6px;
	}
	.mail {
		pointer-events: none;
	}
	/* Centred above the envelope; with a long name it grows to the left, away from the edge of the screen */
	.tag {
		position: absolute;
		right: 0;
		bottom: calc(100% + 2px);
		display: flex;
		justify-content: center;
		width: max-content;
		min-width: 100%;
	}
	.print {
		animation: drop-in 1100ms 240ms var(--ease-out) both;
	}
	@keyframes drop-in {
		from {
			translate: 0 -46px;
			rotate: -5deg;
		}
	}
</style>

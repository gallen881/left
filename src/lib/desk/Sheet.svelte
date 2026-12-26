<script lang="ts">
	// A sheet of tracing paper slides in from the side and covers part of the photo, which stays visible behind it.
	// It is not a dialog: focus is not trapped and there is no backdrop.
	import type { Snippet } from 'svelte';

	let {
		element = $bindable(),
		side,
		small = false,
		accent = null,
		labelledby,
		label,
		children
	}: {
		element?: HTMLElement;
		side: 'left' | 'right';
		small?: boolean;
		/** The colour of the bookmark ribbon, borrowed from the selected object */
		accent?: string | null;
		labelledby?: string;
		label?: string;
		children: Snippet;
	} = $props();
</script>

<section class={['sheet', side, { small }]} bind:this={element} tabindex="-1" aria-labelledby={labelledby} aria-label={label} style:--accent={accent ?? 'var(--graphite)'}>
	<span class="ribbon" aria-hidden="true"></span>
	{@render children()}
</section>

<style>
	.sheet {
		position: fixed;
		top: 50%;
		z-index: 20;
		width: clamp(340px, 30vw, 440px);
		max-height: min(88vh, 760px);
		overflow-y: auto;
		padding: 2.6rem 2.2rem 1.6rem;
		background-color: var(--vellum);
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='f'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .35 0 0 0 0 .32 0 0 0 0 .28 0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23f)'/%3E%3C/svg%3E");
		/* Tracing paper softens what is behind it */
		backdrop-filter: blur(7px) saturate(0.85) brightness(1.06);
		box-shadow: var(--shadow-paper);
		outline: none;
		animation: slide-in 420ms var(--ease-out) both;
	}
	.sheet.small {
		width: 300px;
		padding: 2.6rem 2rem 1.2rem;
	}
	.sheet.right {
		right: clamp(16px, 3vw, 48px);
		transform: translateY(-50%) rotate(-0.6deg);
	}
	.sheet.left {
		left: clamp(16px, 3vw, 48px);
		transform: translateY(-50%) rotate(0.6deg);
		--from: -28px;
	}
	@keyframes slide-in {
		from {
			opacity: 0;
			translate: var(--from, 28px) 0;
		}
	}

	/* The bookmark ribbon: borrows the colour the selected object has in the photo */
	.ribbon {
		position: absolute;
		top: -6px;
		left: 2.2rem;
		width: 14px;
		height: 46px;
		background: var(--accent);
		clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%);
		filter: drop-shadow(1px 2px 1px rgb(45 32 20 / 0.25));
	}
	@media (prefers-reduced-motion: reduce) {
		@keyframes slide-in {
			from {
				opacity: 0;
			}
		}
	}
</style>

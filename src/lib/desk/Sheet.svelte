<script lang="ts" module>
	/** How much of the bottom of the screen the sheet covers on a phone, so the desk can move what it is about up into view; 0 without a sheet */
	export class Covered {
		height = $state(0);
	}
	export const COVERED = Symbol('covered');
	/** A sheet comes up from the bottom on phones held upright, and from the side everywhere else. The style below says the same. */
	export const FROM_BELOW = '(max-width: 640px) and (orientation: portrait)';
</script>

<script lang="ts">
	// A sheet of tracing paper slides in from the side and covers part of the photo, which stays visible behind it.
	// On a phone it comes up from the bottom edge, within reach of the thumb, and is pushed back down to put it away.
	// It is not a dialog: focus is not trapped and there is no backdrop.
	import { getContext, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';

	let {
		element = $bindable(),
		side,
		small = false,
		tall = false,
		accent = null,
		labelledby,
		label,
		onpushed,
		children
	}: {
		element?: HTMLElement;
		side: 'left' | 'right';
		small?: boolean;
		/** On a phone it may take up nearly the whole screen: for writing, where the photo does not need to stay in view */
		tall?: boolean;
		/** The colour of the bookmark ribbon, borrowed from the selected object */
		accent?: string | null;
		labelledby?: string;
		label?: string;
		/** On a phone: the sheet was pushed down off the screen. Without this it cannot be */
		onpushed?: () => void;
		children: Snippet;
	} = $props();

	const below = new MediaQuery(FROM_BELOW);
	const covered = getContext<Covered | undefined>(COVERED);
	let height = $state(0);
	/** The on-screen keyboard: the sheet stands on top of it instead of being hidden behind it */
	let keyboard = $state(0);
	$effect(() => {
		if (!covered) return;
		covered.height = below.current ? height + keyboard : 0;
		return () => (covered.height = 0);
	});
	$effect(() => {
		const seen = window.visualViewport;
		if (!seen || !below.current) return;
		// Zooming in also makes the visible part smaller, but that is not a keyboard
		const look = () => (keyboard = seen.scale > 1.05 ? 0 : Math.max(0, Math.round(window.innerHeight - seen.height - seen.offsetTop)));
		look();
		seen.addEventListener('resize', look);
		seen.addEventListener('scroll', look);
		return () => {
			seen.removeEventListener('resize', look);
			seen.removeEventListener('scroll', look);
			keyboard = 0;
		};
	});

	// Pushing it down. Only from the top of its text: further down the same movement scrolls back up
	let pushed = $state(0);
	let pushing = $state(false);
	function push(el: HTMLElement) {
		let from: { x: number; y: number; at: number } | null = null;
		const start = (e: TouchEvent) => {
			from = null;
			if (!onpushed || !below.current || e.touches.length > 1 || el.scrollTop > 0) return;
			if ((e.target as Element).closest('textarea, input, [data-own-touch]')) return;
			from = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp };
		};
		const move = (e: TouchEvent) => {
			if (!from) return;
			const x = e.touches[0].clientX - from.x, y = e.touches[0].clientY - from.y;
			// The first movement decides: down is a push, anything else is scrolling
			if (!pushing && (y < 6 || Math.abs(x) > y || !e.cancelable)) {
				if (Math.hypot(x, y) > 6) from = null;
				return;
			}
			pushing = true;
			pushed = Math.max(0, y);
			e.preventDefault();
		};
		const end = (e: TouchEvent) => {
			if (pushing && from) {
				const quick = pushed / Math.max(1, e.timeStamp - from.at) > 0.6;
				if (e.type === 'touchend' && (pushed > height * 0.35 || (quick && pushed > 40))) {
					// Let go: it slides the rest of the way off the screen by itself
					from = null;
					pushing = false;
					pushed = height + 20;
					setTimeout(() => ((pushed = 0), onpushed?.()), 170);
					return;
				}
			}
			from = null;
			pushing = false;
			pushed = 0;
		};
		el.addEventListener('touchstart', start, { passive: true });
		el.addEventListener('touchmove', move, { passive: false });
		el.addEventListener('touchend', end);
		el.addEventListener('touchcancel', end);
	}
</script>

<section
	class={['sheet', side, { small, tall, pushing }]}
	bind:this={element}
	bind:offsetHeight={height}
	{@attach push}
	tabindex="-1"
	aria-labelledby={labelledby}
	aria-label={label}
	style:--accent={accent ?? 'var(--graphite)'}
	style:--pushed="{pushed}px"
	style:--keyboard="{keyboard}px"
>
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
	/* On a phone: a sheet lying across the bottom of the screen, with the desk above it. The same condition as FROM_BELOW */
	@media (max-width: 640px) and (orientation: portrait) {
		.sheet.left,
		.sheet.right {
			top: auto;
			right: 8px;
			bottom: calc(var(--keyboard) - 6px); /* The sheet lies a little askew: its lower corners stay off the screen */
			left: 8px;
			width: auto;
			max-height: min(var(--reach, 74dvh), 100dvh - var(--keyboard) - 2rem);
			padding: 2.2rem 1.5rem calc(1.2rem + 6px + env(safe-area-inset-bottom));
			overscroll-behavior: contain;
			transform: translateY(var(--pushed)) rotate(var(--askew, -0.4deg));
			transition: transform 260ms var(--ease-out);
			animation-name: slide-up;
		}
		.sheet.tall {
			--reach: 92dvh;
			padding-top: 1.7rem;
		}
		.sheet.left {
			--askew: 0.4deg;
		}
		.sheet.pushing {
			transition: none;
		}
	}
	@keyframes slide-up {
		from {
			opacity: 0;
			translate: 0 40%;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		@keyframes slide-in {
			from {
				opacity: 0;
			}
		}
		@keyframes slide-up {
			from {
				opacity: 0;
			}
		}
	}
</style>

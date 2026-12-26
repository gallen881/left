<script lang="ts">
	// The decoration box: open in front of the desk, one compartment for each thing. Click to take one out, click again to put it back; drag to place it.
	import type { Arrangement } from './arrangement.svelte';
	import { DECOR } from './decor';
	import Miniature from '../Miniature.svelte';

	let { plan, call }: { plan: Arrangement; /** Something is in the hand: the box is waiting for it; it is now over the box */ call?: 'ready' | 'over' } = $props();

	const pieces = $derived(
		Object.entries(DECOR).map(([id, d]) => ({ id, ...d, out: plan.has(id), color: plan.thing(id)?.object.color ?? d.look.color }))
	);
	let box = $state<HTMLElement>();
	$effect(() => box?.querySelector('button')?.focus({ preventScroll: true }));

	function toggle(id: string, out: boolean) {
		const thing = plan.thing(id);
		if (out) plan.putAway(id);
		else if (thing) plan.takeOut(thing);
	}
</script>

<section class={['box', call]} data-takes-things bind:this={box} aria-label="擺飾盒">
	<ul>
		{#each pieces as p (p.id)}
			<li>
				<button class={['named', { out: p.out }]} type="button" aria-pressed={p.out} aria-label="{p.name}，{p.out ? '擺出來了，按下收回盒子' : '按下拿出來擺'}" data-name={p.name} onclick={() => toggle(p.id, p.out)}>
					<Miniature kind={p.kind} color={p.color} />
				</button>
			</li>
		{/each}
	</ul>
</section>

<style>
	/* A shallow box seen from the front: thick pink cardboard outside, divided into compartments inside */
	.box {
		position: fixed;
		z-index: 20;
		bottom: clamp(10px, 2.4vh, 26px);
		left: calc(50% + min(3vw, 40px));
		width: clamp(330px, 28vw, 430px);
		padding: 9px 9px 20px;
		background:
			linear-gradient(180deg, transparent calc(100% - 12px), rgb(45 32 20 / 0.16) calc(100% - 12px), rgb(45 32 20 / 0.05)),
			var(--card);
		border-radius: 3px;
		box-shadow: var(--shadow-paper), 0 16px 24px -12px rgb(45 32 20 / 0.5);
		--card: #dd9dab;
		transform: rotate(-0.5deg);
		transition:
			translate 200ms var(--ease-out),
			opacity 200ms ease,
			box-shadow 200ms ease;
		animation: lift-in 420ms var(--ease-out) backwards;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		background: linear-gradient(180deg, #e3c6c8, #f3dfe0 45%, #f8e9e8);
		box-shadow: inset 0 9px 12px -5px rgb(45 32 20 / 0.38), inset 3px 0 5px -3px rgb(45 32 20 / 0.2), inset -3px 0 5px -3px rgb(45 32 20 / 0.2);
	}
	button {
		display: grid;
		width: 100%;
		padding: 16px 12px 10px;
		border: 0;
		background: none;
		cursor: pointer;
	}
	/* The box sits at the very bottom of the screen, so names appear above it */
	button.named::after {
		top: auto;
		bottom: calc(100% + 14px);
	}
	button :global(svg) {
		transition:
			translate 240ms var(--ease-out),
			opacity 200ms ease,
			filter 200ms ease;
	}
	button:hover :global(svg) {
		translate: 0 -6px;
	}
	/* Taken out: only the mark it pressed is left in the compartment */
	.out :global(svg) {
		opacity: 0.2;
		filter: grayscale(1) brightness(0.5);
	}
	.out:hover :global(svg) {
		translate: 0 0;
		opacity: 0.42;
	}
	/* The box fades while something is in the hand, so the desk behind it shows; it catches the thing once it is above */
	.ready {
		opacity: 0.75;
	}
	.over {
		translate: 0 -6px;
		box-shadow: 0 0 0 1.5px #fffdf8, 0 0 14px rgb(255 249 236 / 0.8), 0 22px 28px -12px rgb(45 32 20 / 0.5);
	}
	/* On a phone: as wide as the screen, below the desk top */
	@media (max-width: 640px) {
		.box {
			right: 14px;
			bottom: calc(12px + env(safe-area-inset-bottom));
			left: 14px;
			width: auto;
		}
	}
	/* On its side a phone is short: a small box in the corner */
	@media (max-height: 480px) {
		.box {
			width: 250px;
		}
		button {
			padding: 8px 10px 5px;
		}
	}
	@keyframes lift-in {
		from {
			opacity: 0;
			translate: 0 40px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		@keyframes lift-in {
			from {
				opacity: 0;
			}
		}
		button:hover :global(svg) {
			translate: 0 0;
		}
	}
</style>

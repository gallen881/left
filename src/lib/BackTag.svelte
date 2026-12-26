<!-- The small tag in the top left corner: back to the desk. Every page other than the desk uses it to go back. -->
<nav class="back" aria-label="回到書桌">
	<a class="tag-link" href="/">
		<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M18 8.2 C14 7.6 9 8.4 3 8" /><path d="M7.4 3.6 L2.6 8 L7.2 12.6" /></svg>
		回到書桌
	</a>
</nav>

<style>
	.back {
		position: fixed;
		top: clamp(16px, 3vh, 32px);
		left: clamp(16px, 3vw, 40px);
		z-index: 5;
	}
	.tag-link {
		display: inline-flex;
		align-items: center;
		gap: 0.55em;
		padding: 0.45rem 1rem 0.5rem 0.85rem;
		background: var(--paper);
		box-shadow: var(--shadow-paper);
		font-size: var(--step-0);
		text-decoration: none;
		transform: rotate(-1.5deg);
		transition: transform 220ms var(--ease-out);
	}
	.tag-link:hover {
		transform: rotate(-1.5deg) translateY(-2px);
	}
	.tag-link svg {
		width: 1.15em;
		height: 1em;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>

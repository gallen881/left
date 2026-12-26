<script lang="ts">
	// How a note is fixed to the board: visitors use pins, in rotating colours; the owner uses the washi tape from their drawer, recognisable at a glance.
	let { n = 0, tape = null }: { n?: number; /** Only on the owner's notes: the colour of the tape */ tape?: string | null } = $props();
	const HEADS = ['#9a3b2e', '#3f5468', '#c08a2a', '#5f7a5a'];
</script>

{#if tape}
	<span class="tape" style:--tape={tape}></span>
{:else}
	<svg viewBox="0 0 20 20" aria-hidden="true">
		<ellipse cx="12" cy="13" rx="6.5" ry="5" fill="rgb(40 28 16 / 0.28)" />
		<circle cx="10" cy="10" r="7" fill={HEADS[n % HEADS.length]} />
		<circle cx="7.6" cy="7.4" r="2.2" fill="rgb(255 255 255 / 0.45)" />
	</svg>
{/if}

<style>
	svg {
		display: block;
	}
	/* Sized from the pin's cell: 2.7 times as wide, half on the paper and half on the board */
	.tape {
		position: absolute;
		top: -45%;
		left: -85%;
		width: 270%;
		height: 90%;
		background:
			repeating-linear-gradient(90deg, rgb(255 255 255 / 0.09) 0 1px, transparent 1px 4px),
			linear-gradient(180deg, rgb(255 255 255 / 0.22), transparent 40%, rgb(45 32 20 / 0.1)),
			color-mix(in srgb, var(--tape) 88%, transparent);
		clip-path: polygon(3% 0, 0 17%, 3% 33%, 0.5% 50%, 3.5% 67%, 0 83%, 3% 100%, 97% 100%, 100% 83%, 97% 67%, 99.5% 50%, 96.5% 33%, 100% 17%, 97% 0);
		transform: rotate(-3deg);
	}
</style>

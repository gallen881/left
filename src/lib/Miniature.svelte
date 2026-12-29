<script lang="ts">
	// Things on the desk drawn as small pictures: books, albums, sticky notes and decorations, in the colour they have on the desk.
	// The little box and the ball both have their bottom centre at (48, 56) and are 48 wide: the tape uses them as stand-ins until they are in the photo.
	import type { DecorKind } from './desk/decor';

	let {
		kind,
		color = 'transparent',
		resting = true
	}: {
		kind: 'book' | 'album' | 'sticky' | DecorKind;
		/** Without one it is only an outline in pencil: something that is not there yet */
		color?: string;
		/** Whether there is a shadow below */
		resting?: boolean;
	} = $props();
	// Small lamps hanging in an arc
	const string = Array.from({ length: 9 }, (_, i) => [7 + i * 10.25, 15 + 26 * Math.sin((Math.PI * i) / 8)]);
</script>

<svg class={{ outline: color === 'transparent' }} viewBox="0 0 96 64" aria-hidden="true" style:--c={color}>
	{#if kind === 'lights'}
		<path class="wire" d="M{string.map(([x, y]) => `${x} ${y - 5}`).join(' L')}" />
		{#each string as [x, y]}
			<path class="cap" d="M{x - 1.6} {y - 5.6} h3.2 v3 h-3.2 Z" />
			<ellipse class="bulb" cx={x} cy={y} rx="3" ry="3.8" />
		{/each}
	{:else if kind === 'ball'}
		{#if resting}<ellipse class="shade" cx="52" cy="55" rx="25" ry="5" />{/if}
		<circle class="lid edge" cx="48" cy="32" r="24" />
		<path class="turn" d="M71 25 A24 24 0 0 1 28 45.4 A30 30 0 0 0 71 25 Z" />
		<ellipse class="gleam" cx="39" cy="20.6" rx="7" ry="4.4" transform="rotate(-34 39 20.6)" />
	{:else if kind === 'box'}
		{#if resting}<ellipse class="shade" cx="53" cy="55" rx="29" ry="5" />{/if}
		<path class="spine edge" d="M26 24 H70 V56 H26 Z" />
		<path class="lid edge" d="M24 15 H72 V27 H24 Z" />
		<path class="lid edge" d="M27.4 9 H68.6 L72 15 H24 Z" />
		<path class="tie" d="M44.4 9 H51.6 V56 H44.4 Z" />
		<path class="tie loop" d="M48 9 C40 -2 29 0 31.4 5.4 C33 9 42 9.4 48 9 C54 9.4 63 9 64.6 5.4 C67 0 56 -2 48 9 Z" />
	{:else if kind === 'sticky'}
		<path class="shade" d="M22 53 L80 50 L84 55 L30 58 Z" />
		<path class="lid note" d="M26 14 L72 10 L80 48 C62 51 44 52 22 52 Z" />
		<path class="curl" d="M80 48 C74 49 68 50 64 50.4 C70 46 74 42 78.4 40.4 Z" />
	{:else}
		<path class="shade" d="M10 53 L70 58 L92 44 L88 38 L20 44 Z" />
		<path class="lid" d="M8 28 L30 10 L90 14 L70 34 Z" />
		<path class="spine" d="M8 28 L70 34 L70 {kind === 'album' ? 55 : 50} L8 {kind === 'album' ? 49 : 44} Z" />
		<path class="pages" d="M70 34 L90 14 L90 {kind === 'album' ? 33 : 29} L70 {kind === 'album' ? 55 : 50} Z" />
		<path class="name" d={kind === 'album' ? 'M38 17 L62 18.6 L56 25 L32 23.2 Z' : 'M18 33.4 L42 35.8 L42 42 L18 39.6 Z'} />
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		overflow: visible;
		stroke-linejoin: round;
	}
	.shade {
		fill: rgb(45 32 20 / 0.2);
		filter: blur(2.5px);
	}
	.lid {
		fill: var(--c);
	}
	/* A yellow sticky note still shows on yellow paper */
	.note {
		stroke: rgb(45 32 20 / 0.3);
		stroke-width: 1;
		filter: drop-shadow(1px 3px 3px rgb(45 32 20 / 0.28));
	}
	.spine {
		fill: color-mix(in srgb, var(--c) 78%, #2d2014);
	}
	.pages {
		fill: #efe7d6;
	}
	.curl {
		fill: color-mix(in srgb, var(--c) 72%, white);
	}
	.edge {
		stroke: rgb(45 32 20 / 0.22);
		stroke-width: 0.8;
	}
	.turn {
		fill: color-mix(in srgb, var(--c) 78%, #2d2014);
		opacity: 0.6;
	}
	.gleam {
		fill: color-mix(in srgb, var(--c) 30%, white);
		opacity: 0.8;
	}
	.tie {
		fill: #fbf4ee;
		stroke: rgb(45 32 20 / 0.2);
		stroke-width: 0.7;
	}
	.wire {
		fill: none;
		stroke: #a8998a;
		stroke-width: 1.1;
	}
	.cap {
		fill: #a8998a;
	}
	.bulb {
		fill: color-mix(in srgb, var(--c) 45%, white);
		stroke: color-mix(in srgb, var(--c) 82%, #2d2014);
		stroke-width: 0.7;
		filter: drop-shadow(0 0 2.5px var(--c)) drop-shadow(0 0 5px var(--c));
	}
	.name {
		fill: #f3ecdc;
	}
	.outline path {
		fill: none;
		stroke: var(--graphite);
		stroke-width: 1.5;
		stroke-dasharray: 5 3.6;
		stroke-linecap: round;
	}
	.outline .shade,
	.outline .name {
		display: none;
	}
</style>

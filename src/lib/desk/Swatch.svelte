<script lang="ts" module>
	/** A sample of each material, cut the way that material would be: cloth with pinked edges, a wooden chip with a hole, paint as a brush stroke */
	const SHAPES = {
		oak: 'M4 5 L60 4 L60.6 43 L4.4 44 Z M11.4 11 a2.6 2.6 0 1 0 0.01 0 Z',
		paint: 'M5 13 C9 6 14 9 20 6.4 C32 3 44 6 52 5 C58 4.4 61 9 57 12 C62 15 60 19 57.4 21 C62 26 58 29 59 33 C59 40 50 38 44 41 C34 44.6 22 41 13 43 C6 44 3 39 6.4 35 C2 31 6 27 4.6 23 C3.4 19 7 17 5 13 Z',
		cloth: '',
		linen: '',
		leather: 'M8 7 C18 2.6 27 7 37 4.6 C47 2.6 57 5 59 13 C61.6 21 57.4 27 59.4 34 C60 42.6 49 43.4 40 42.4 C29 41 21 45.4 11.6 42.6 C3 40 6 31 5 24 C4 17 2.6 11 8 7 Z',
		plaster: 'M7 9 L17 5.4 L29 7.4 L41 4.4 L56 7 L60 17 L57 28 L59.4 38 L47 43 L33 41 L20 44 L6.4 40.6 L4 28 L6.4 19 Z',
		cork: 'M10 4 L54 4 C58 4 60 6 60 10 L60 38 C60 42 58 44 54 44 L10 44 C6 44 4 42 4 38 L4 10 C4 6 6 4 10 4 Z',
		brass: 'M32 3.6 C44 3.6 52.4 12.6 52.4 24 C52.4 35.4 44 44.4 32 44.4 C20 44.4 11.6 35.4 11.6 24 C11.6 12.6 20 3.6 32 3.6 Z',
		glow: 'M32 4 C42 4 49.6 11.4 49.6 21 C49.6 28 45 31.6 42 35.6 L41 44 L23 44 L22 35.6 C19 31.6 14.4 28 14.4 21 C14.4 11.4 22 4 32 4 Z',
		paper: 'M6 5 L59 4 L60 36 C53 40.6 44 43 33 43.6 L7 44.6 Z'
	};
	// The edge of cloth cut with pinking shears
	const pinked = (() => {
		const p: [number, number][] = [];
		const teeth = (x0: number, y0: number, x1: number, y1: number, n: number, nx: number, ny: number) => {
			for (let i = 0; i < n; i++) {
				p.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
				p.push([x0 + ((x1 - x0) * (i + 0.5)) / n + nx * 2.6, y0 + ((y1 - y0) * (i + 0.5)) / n + ny * 2.6]);
			}
		};
		teeth(5, 7, 59, 5, 12, 0, 1);
		teeth(59, 5, 60, 42, 8, -1, 0);
		teeth(60, 42, 6, 44, 12, 0, -1);
		teeth(6, 44, 5, 7, 8, 1, 0);
		return 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L') + ' Z';
	})();
	SHAPES.cloth = SHAPES.linen = pinked;
	let made = 0;
</script>

<script lang="ts">
	import type { Material } from './looks';

	let { material, color }: { material: Material; color: string } = $props();
	const id = `swatch-${++made}`;
</script>

<svg class={material} viewBox="0 0 64 48" aria-hidden="true" style:--c={color}>
	<defs>
		<clipPath {id}><path d={SHAPES[material]} clip-rule="evenodd" /></clipPath>
	</defs>
	<path class="body" d={SHAPES[material]} fill-rule="evenodd" />
	<g clip-path="url(#{id})">
		{#if material === 'oak'}
			<path class="dark" d="M0 12 C20 9 40 15 64 11 M0 19 C16 17 26 23 40 20 S58 17 64 19 M0 27 C22 24 30 31 64 26 M0 34 C18 37 36 31 64 35 M0 40 C24 38 44 42 64 40" />
			<path class="lit" d="M0 15 C24 13 40 18 64 15 M0 31 C20 29 44 33 64 30" />
		{:else if material === 'linen'}
			{#each { length: 16 } as _, i}<path class="dark thin" d="M{i * 4 + 2} 0 V48" /><path class="lit thin" d="M0 {i * 3 + 1.5} H64" />{/each}
		{:else if material === 'cloth'}
			<path class="lit wide" d="M-4 40 C16 30 40 26 70 6" />
			<path class="dark wide" d="M0 54 C24 44 48 40 70 28" />
		{:else if material === 'leather'}
			<path class="stitch" d="M11 11 C22 7.4 30 10.4 38 8.6 C48 7 54 9.4 55.4 15 C57 22 53.6 28 55.4 34 C54 39.4 46 39.4 40 38.6 C30 37.4 22 41 13 38.6 C7.6 36 9.6 30 9 24 C8.4 18 7.4 14 11 11 Z" />
			<path class="dark thin" d="M18 18 L24 21 L22 27 M24 21 L32 18 L37 23 L33 29 L26 30 L22 27 M37 23 L45 21 L47 28 L41 32 L33 29 M41 32 L39 37" />
		{:else if material === 'plaster'}
			<path class="lit wide" d="M2 18 C20 8 42 16 64 8" />
			<path class="dark thin" d="M10 30 C24 24 40 32 58 25 M16 37 C28 33 36 37 48 34" />
		{:else if material === 'cork'}
			{#each { length: 46 } as _, i}<circle class={i % 3 ? 'speck' : 'speck light'} cx={(i * 23.7) % 64} cy={(i * 13.3) % 48} r={0.8 + (i % 4) * 0.35} />{/each}
		{:else if material === 'glow'}
			<circle class="shine" cx="32" cy="21" r="11" />
			<path class="screw" d="M20 36.4 H44 V46 H20 Z" />
			<path class="dark thin" d="M21 39.4 H43 M21 42 H43" />
		{:else if material === 'brass'}
			<ellipse class="shine" cx="25" cy="15" rx="9" ry="5.4" transform="rotate(-28 25 15)" />
			<path class="dark wide" d="M14 36 C26 46 42 44 53 30" />
		{:else if material === 'paint'}
			<path class="lit" d="M8 14 C22 9 40 12 56 9 M7 24 C24 20 38 24 58 19" />
			<path class="dark" d="M7 34 C22 31 40 35 58 30 M12 39 C26 37 40 39 50 37" />
		{:else}
			<path class="curl" d="M60 36 C53 40.6 44 43 33 43.6 C42 40 49 36 52 31 Z" />
		{/if}
	</g>
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		overflow: visible;
		filter: drop-shadow(1px 2px 1.5px rgb(45 32 20 / 0.32));
	}
	path {
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.body {
		fill: var(--c);
		stroke: rgb(45 32 20 / 0.22);
		stroke-width: 0.8;
	}
	.screw {
		fill: #a8998a;
	}
	.glow .shine {
		filter: blur(3px);
	}
	.dark {
		stroke: color-mix(in srgb, var(--c) 72%, #2d2014);
		stroke-width: 1.1;
		opacity: 0.7;
	}
	.lit {
		stroke: color-mix(in srgb, var(--c) 70%, white);
		stroke-width: 1.2;
		opacity: 0.75;
	}
	.thin {
		stroke-width: 0.8;
	}
	.wide {
		stroke-width: 9;
		opacity: 0.28;
	}
	.stitch {
		stroke: color-mix(in srgb, var(--c) 40%, #f3ecdc);
		stroke-width: 1.2;
		stroke-dasharray: 3 2.4;
	}
	.speck {
		fill: color-mix(in srgb, var(--c) 58%, #2d2014);
		opacity: 0.55;
	}
	.speck.light {
		fill: color-mix(in srgb, var(--c) 60%, white);
	}
	.shine {
		fill: color-mix(in srgb, var(--c) 25%, white);
		opacity: 0.85;
	}
	.curl {
		fill: color-mix(in srgb, var(--c) 72%, white);
		stroke: rgb(45 32 20 / 0.18);
		stroke-width: 0.6;
	}
</style>

<script lang="ts" module>
	/** One shape: without fill it is only a line; w is the line width */
	interface Shape {
		d: string;
		fill?: string;
		stroke?: string;
		w?: number;
	}
	const disc = (x: number, y: number, r: number) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;
	const INK = '#4a3a30', GLOSS = 'rgb(255 255 255 / 0.75)';

	/** shapes give the die-cut outline (the white border follows them), marks are drawn on top */
	const ART: Record<StickerName, { shapes: Shape[]; marks: Shape[] }> = {
		star: {
			shapes: [{ d: 'M50 6 L62 36 L94 38 L69 58 L78 91 L50 72 L22 91 L31 58 L6 38 L38 36 Z', fill: '#efc24a', stroke: '#d9a730' }],
			marks: [{ d: 'M40 40 C44 33 49 29 52 27', stroke: GLOSS, w: 4 }]
		},
		heart: {
			shapes: [{ d: 'M50 88 C22 68 9 51 11 33 C13 15 36 10 50 29 C64 10 87 15 89 33 C91 51 78 68 50 88 Z', fill: '#d8705f', stroke: '#b9523f' }],
			marks: [{ d: 'M22 40 C21 30 27 24 34 24', stroke: GLOSS, w: 4.5 }]
		},
		flower: {
			shapes: [
				...[[50, 27], [72, 43], [63.5, 69], [36.5, 69], [28, 43]].map(([x, y]) => ({ d: disc(x, y, 17.5), fill: '#e9a6ad', stroke: '#cf8089' })),
				{ d: disc(50, 51, 20), fill: '#e9a6ad' }
			],
			marks: [
				{ d: disc(50, 51, 11.5), fill: '#f0c75a', stroke: '#d9a730' },
				{ d: 'M50 33 L50 26 M66 46 L72 43 M60 65 L63 71 M40 65 L37 71 M34 46 L28 43', stroke: '#cf8089', w: 2 },
				{ d: 'M44 49 C45 46 47 45 49 45', stroke: GLOSS, w: 2.6 }
			]
		},
		sprout: {
			shapes: [
				{ d: 'M24 90 C27 75 73 75 76 90 Z', fill: '#8c6b4f', stroke: '#6f523a' },
				{ d: 'M50 80 C49 68 49 58 50 46', stroke: '#6d8f58', w: 6 },
				{ d: 'M50 54 C44 32 27 24 9 28 C12 48 29 60 50 54 Z', fill: '#8fb27a', stroke: '#6d8f58' },
				{ d: 'M50 46 C53 22 71 11 91 14 C91 37 75 52 50 46 Z', fill: '#a4c48c', stroke: '#6d8f58' }
			],
			marks: [
				{ d: 'M46 51 C36 45 27 38 18 34', stroke: '#6d8f58', w: 2 },
				{ d: 'M54 42 C64 36 73 28 82 21', stroke: '#6d8f58', w: 2 },
				{ d: 'M62 28 C67 23 72 20 77 19', stroke: GLOSS, w: 3 }
			]
		},
		cat: {
			shapes: [{ d: 'M18 50 L17 14 L39 27 C46 25 54 25 61 27 L83 14 L82 50 C87 72 71 88 50 88 C29 88 13 72 18 50 Z', fill: '#e8a865', stroke: '#c98543' }],
			marks: [
				{ d: 'M23 24 L24 36 L33 30 Z M77 24 L76 36 L67 30 Z', fill: '#f3cdb4' },
				{ d: 'M50 30 L50 41 M41 31 L42.5 39 M59 31 L57.5 39', stroke: '#c98543', w: 3.4 },
				{ d: 'M35 54 L35 58 M65 54 L65 58', stroke: INK, w: 6 },
				{ d: 'M47 65 L53 65 L50 68.4 Z', fill: INK, stroke: INK, w: 2 },
				{ d: 'M50 69 C49 75 42 76 40 72 M50 69 C51 75 58 76 60 72', stroke: INK, w: 2.4 },
				{ d: 'M27 66 L15 63 M27 71 L16 73 M73 66 L85 63 M73 71 L84 73', stroke: INK, w: 1.8 }
			]
		},
		cup: {
			shapes: [
				{ d: 'M70 52 C90 47 91 75 67 73', stroke: '#6f94a8', w: 7 },
				{ d: 'M36 33 C31 27 41 22 36 13 M52 33 C47 27 57 22 52 13', stroke: '#c3b5a6', w: 3.6 },
				{ d: 'M17 42 L74 42 L70 78 C69 85 64 88 58 88 L33 88 C27 88 22 85 21 78 Z', fill: '#8db0c2', stroke: '#6f94a8' }
			],
			marks: [
				{ d: 'M22 47 L69 47 L68.6 50 L22.4 50 Z', fill: '#a8794d' },
				{ d: 'M46 76 C37 70 34 65 36 61 C38 57 43 58 46 62 C49 58 54 57 56 61 C58 65 55 70 46 76 Z', fill: '#f6f2ea' },
				{ d: 'M27 58 L28.6 73', stroke: GLOSS, w: 3.6 }
			]
		},
		moon: {
			shapes: [{ d: 'M64 10 C35 8 13 29 14 54 C15 78 40 94 64 87 C74 84 81 78 86 70 C62 75 44 61 43 41 C42 28 50 16 64 10 Z', fill: '#f0cf72', stroke: '#d4ad45' }],
			marks: [
				{ d: 'M26 53 C28 57 33 57 35 53', stroke: INK, w: 2.8 },
				{ d: 'M37 69 C40 72 45 72 47 69', stroke: INK, w: 2.8 },
				{ d: 'M24 40 C26 32 32 25 39 21', stroke: GLOSS, w: 3.6 }
			]
		},
		smile: {
			shapes: [{ d: disc(50, 50, 38), fill: '#f3c950', stroke: '#dba631' }],
			marks: [
				{ d: 'M37 41 L37 46 M63 41 L63 46', stroke: INK, w: 6 },
				{ d: 'M33 59 C40 72 60 72 67 59', stroke: INK, w: 4 },
				{ d: `${disc(26, 56, 5)} ${disc(74, 56, 5)}`, fill: '#eba47c' },
				{ d: 'M21 38 C25 28 32 22 40 20', stroke: GLOSS, w: 4 }
			]
		}
	};
</script>

<script lang="ts">
	// Die-cut stickers with a white border.
	import { STICKERS, type StickerName } from './notes';

	let { name }: { name: string } = $props();
	const art = $derived(ART[name as StickerName] ?? ART.star);
</script>

<svg class="sticker" viewBox="0 0 100 100" role="img" aria-label="{STICKERS[name as StickerName] ?? ''}貼紙">
	{#each art.shapes as s}
		<path d={s.d} fill={s.fill ? '#fffdf8' : 'none'} stroke="#fffdf8" stroke-width={(s.w ?? 1.5) + 11} />
	{/each}
	{#each [...art.shapes, ...art.marks] as s}
		<path d={s.d} fill={s.fill ?? 'none'} stroke={s.stroke ?? 'none'} stroke-width={s.w ?? 1.5} />
	{/each}
</svg>

<style>
	.sticker {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
		stroke-linecap: round;
		stroke-linejoin: round;
		filter: drop-shadow(2px 3px 2px rgb(45 32 20 / 0.32));
	}
</style>

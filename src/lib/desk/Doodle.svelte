<script lang="ts">
	// Drawing on a note: each stroke is one SVG path, with coordinates from 0 to 100.
	import { LIMIT } from './notes';

	let { strokes = $bindable() }: { strokes: string[] } = $props();

	let points = $state.raw<[number, number][]>([]);
	let pen: number | null = null;

	const at = (e: PointerEvent, box: DOMRect): [number, number] => {
		const place = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
		return [place(((e.clientX - box.left) / box.width) * 100), place(((e.clientY - box.top) / box.height) * 100)];
	};

	/** Every segment curves to the midpoint of two points, which keeps the line smooth */
	function trace(p: [number, number][]): string {
		if (!p.length) return '';
		const mid = (i: number) => p[i].map((v, k) => Math.round((v + p[i + 1][k]) * 5) / 10).join(' ');
		let d = `M${p[0].join(' ')}`;
		for (let i = 1; i < p.length - 1; i++) d += `Q${p[i].join(' ')} ${mid(i)}`;
		return `${d}L${p[p.length - 1].join(' ')}`;
	}

	const full = $derived(strokes.reduce((n, s) => n + s.length + 3, 0) >= LIMIT.ink - 2000);

	function start(e: PointerEvent) {
		if (e.button !== 0 || pen !== null || full) return;
		e.preventDefault();
		const el = e.currentTarget as SVGSVGElement;
		el.setPointerCapture(e.pointerId);
		pen = e.pointerId;
		points = [at(e, el.getBoundingClientRect())];
	}

	function draw(e: PointerEvent) {
		if (e.pointerId !== pen) return;
		const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
		const next = [...points];
		for (const step of e.getCoalescedEvents?.() ?? [e]) {
			const p = at(step, box), last = next[next.length - 1];
			if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 1.2) next.push(p);
		}
		points = next;
		// A stroke that gets too long is finished, and a new one continues from the same place
		if (points.length > 140) {
			strokes = [...strokes, trace(points)];
			points = [points[points.length - 1]];
			if (full) stop(e);
		}
	}

	function stop(e: PointerEvent) {
		if (e.pointerId !== pen) return;
		pen = null;
		strokes = [...strokes, trace(points)];
		points = [];
	}
</script>

<svg
	viewBox="0 0 100 100"
	role="img"
	data-own-touch
	aria-label={strokes.length ? `畫了 ${strokes.length} 筆` : '空白的紙，可以在上面畫'}
	onpointerdown={start}
	onpointermove={draw}
	onpointerup={stop}
	onpointercancel={stop}
>
	{#each strokes as d}<path {d} />{/each}
	{#if points.length}<path d={trace(points)} />{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		fill: none;
		stroke: var(--graphite);
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		touch-action: none;
		/* The cursor is a pencil, with its tip at the lower left */
		cursor:
			url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cpath d='M2 26 L4.6 18.6 L19.4 3.8 L24.2 8.6 L9.4 23.4 Z' fill='%23d9a441' stroke='%2334302c' stroke-width='1.4' stroke-linejoin='round'/%3E%3Cpath d='M2 26 L4.6 18.6 L9.4 23.4 Z' fill='%23efdcb8' stroke='%2334302c' stroke-width='1.4' stroke-linejoin='round'/%3E%3C/svg%3E") 2 26,
			crosshair;
	}
</style>

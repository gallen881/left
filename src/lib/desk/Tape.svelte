<script lang="ts">
	// The tape: the owner drags things around the desk. Each thing is cut out of the photo, grows and shrinks with distance and can be stacked on others;
	// new things that are not in the photo yet are shown as a plain box. All of this is a sketch: the server takes a new photo once it is taped down.
	import type { Arrangement } from './arrangement.svelte';
	import { bulbs, DECOR, LIGHTS } from './decor';
	import { absolute, clampToDesk, footprint, project, stackFrom, type Item, type Placed } from './layout';
	import { everyFrame, keepsStill } from './sweep.svelte';
	import type { Desk, DeskObject, Tools } from './types';
	import Miniature from '../Miniature.svelte';

	let {
		desk,
		tools,
		plan,
		toPhoto,
		objectAt,
		sweeps = false,
		edge,
		onboard,
		onshelf,
		hint = $bindable(null),
		beckon = $bindable({})
	}: {
		desk: Desk;
		tools: Tools;
		plan: Arrangement;
		/** Turns window coordinates into photo coordinates */
		toPhoto: (clientX: number, clientY: number) => [number, number];
		/** Which object was originally at this point of the photo */
		objectAt: (x: number, y: number) => DeskObject | null;
		/** The desk is larger than the screen: a finger next to the things slides it */
		sweeps?: boolean;
		/** Something is being carried here: slides the desk along at the edge of the screen, and returns whether it moved */
		edge?: (clientX: number, clientY: number, seconds: number) => boolean;
		onboard: () => void;
		onshelf: () => void;
		/** The name of what is pointed at, and where it is in the photo */
		hint?: { text: string; x: number; y: number } | null;
		/** Ask the desk to light up the drawer or the board */
		beckon?: { drawer?: 'ready' | 'over'; board?: 'over'; /** The string lights have been taken down */ unhung?: boolean };
	} = $props();

	interface Piece {
		item: Item;
		/** Cut out of the photo: the original object, with its current offset and size */
		cut?: { o: DeskObject; ax: number; ay: number; dx: number; dy: number; s: number };
		/** The faces of a box, standing in for something that is not in the photo */
		faces: { points: [number, number][]; shade: string }[];
		/** A decoration not in the photo yet: a drawn stand-in, with its bottom centre at (x, y) and s pixels per unit */
		drawn?: { x: number; y: number; s: number };
		/** Every lamp on the string */
		string?: [number, number][];
		/** Clicking anywhere inside counts as picking it up */
		reach: [number, number][][];
		/** What is in front of what: higher is further forward */
		rank: number;
		held: boolean;
		/** The area it takes up on screen [x, y, width, height]; the layer is only this big, which keeps dragging smooth */
		area: number[];
		top: [number, number];
		moved: boolean;
	}

	const cam = $derived(tools.camera);
	const before = $derived(absolute(tools.photographed));
	const inPhoto = $derived(new Map([...desk.objects, ...tools.decor].map((o) => [o.id, o])));
	const photo = $derived(`image-set(url("${desk.base}${desk.desk.avif}") type("image/avif"), url("${desk.base}${desk.desk.webp}") type("image/webp"))`);

	/** In the hand: it follows the pointer, (lx, ly) away from where it would land; it only drops when let go */
	let grabbed = $state.raw<{ id: string; from: [number, number]; base: [number, number]; items: Item[]; lx: number; ly: number; moving: boolean } | null>(null);
	const inHand = $derived(grabbed?.moving ? stackFrom(plan.items, grabbed.id) : new Set<string>());
	let overDrawer = $state(false);
	let hovered = $state<string | null>(null);
	let focused = $state<string | null>(null);

	const px = (x: number, y: number, z: number): [number, number] => {
		const p = project(cam, x, y, z);
		return [p.x, p.y];
	};

	function box(item: Item, p: Placed, inset = 0): Piece['faces'] {
		const c = footprint(item, p.x, p.y, inset);
		const face = (points: [number, number][], shade: string) => ({ points, shade });
		const lid = face(c.map(([x, y]) => px(x, y, p.top)), `color-mix(in srgb, ${item.color} 90%, white)`);
		if (item.kind === 'sticky') return [lid];
		const sides = c.flatMap((a, i) => {
			const b = c[(i + 1) % 4];
			// Draw only the faces towards the camera (2 metres straight ahead)
			const facing = (b[1] - a[1]) * (0 - (a[0] + b[0]) / 2) - (b[0] - a[0]) * (-200 - (a[1] + b[1]) / 2);
			return facing > 0 ? [face([px(...a, p.z), px(...b, p.z), px(...b, p.top), px(...a, p.top)], `color-mix(in srgb, ${item.color} 78%, #2d2014)`)] : [];
		});
		return [...sides, lid];
	}

	function around(points: [number, number][]): number[] {
		const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
		const x = Math.floor(Math.min(...xs)) - 2, y = Math.floor(Math.min(...ys)) - 2;
		return [x, y, Math.ceil(Math.max(...xs)) + 2 - x, Math.ceil(Math.max(...ys)) + 2 - y];
	}

	const pieces = $derived.by((): Piece[] => {
		const byId = new Map(plan.items.map((o) => [o.id, o]));
		const root = (o: Item): Item => (o.on && byId.has(o.on) ? root(byId.get(o.on)!) : o);
		const order = [...plan.items].sort(
			// Far things are drawn first, and each stack from the bottom up; what is in the hand comes last, in front
			(a, b) => +inHand.has(a.id) - +inHand.has(b.id) || plan.where.get(root(b).id)!.y - plan.where.get(root(a).id)!.y || plan.where.get(a.id)!.z - plan.where.get(b.id)!.z
		);
		return plan.items
			.map((item): Piece => {
				const p = plan.where.get(item.id)!;
				const now = project(cam, p.x, p.y, p.z);
				const was = before.get(item.id);
				const o = inPhoto.get(item.id);
				const decor = item.id in DECOR;
				const string = item.kind === 'lights' ? bulbs(item.size).map((b) => px(...b)) : undefined;
				const solid = string ? [] : box(item, p, was && o ? 0.5 : 0);
				// String lights: every short stretch between two lamps can be grabbed
				const reach = string ? string.slice(1).map(([x, y], i): [number, number][] => [[string[i][0] - 9, string[i][1] - 13], [x + 9, y - 13], [x + 9, y + 10], [string[i][0] - 9, string[i][1] + 10]]) : solid.map((f) => f.points);
				const faces = decor ? [] : solid;
				const wide = px(p.x + item.size[0] / 2, p.y, p.z)[0] - px(p.x - item.size[0] / 2, p.y, p.z)[0];
				const drawn = decor && !string ? { x: now.x, y: now.y, s: wide / 48 } : undefined;
				const common = { item, reach, drawn, string, rank: order.indexOf(item), held: inHand.has(item.id) };
				if (!was || !o) return { ...common, faces, area: around([...common.reach.flat(), ...(drawn ? [[drawn.x - 32 * drawn.s, drawn.y - 60 * drawn.s] as [number, number], [drawn.x + 36 * drawn.s, drawn.y + 6 * drawn.s] as [number, number]] : [])]), top: string ? string[string.length >> 1] : px(p.x, p.y, p.top), moved: true };
				const a = project(cam, was.x, was.y, was.z);
				const cut = { o, ax: a.x, ay: a.y, dx: now.x - a.x, dy: now.y - a.y, s: a.w / now.w };
				const [x0, y0, x1] = o.bbox;
				const [mx0, my0, mx1, my1] = o.maskBox;
				const corners = [[mx0, my0], [mx1, my1]].map(([x, y]): [number, number] => [now.x + (x - a.x) * cut.s, now.y + (y - a.y) * cut.s]);
				return {
					...common,
					cut,
					string: undefined,
					faces: item.kind === 'sticky' ? [] : faces,
					area: around([...common.reach.flat(), ...corners]),
					top: [now.x + ((x0 + x1) / 2 - a.x) * cut.s, now.y + (y0 - a.y) * cut.s],
					moved: Math.abs(cut.dx) + Math.abs(cut.dy) > 0.5
				};
			});
	});
	/** Where it lands when let go: a shadow on the desk top */
	const landing = $derived.by(() => {
		if (!grabbed?.moving || overDrawer) return null;
		const item = plan.items.find((o) => o.id === grabbed!.id)!;
		if (item.kind === 'lights') return null; // It hangs on the wall and returns to its nails when let go
		const p = plan.where.get(item.id)!;
		return footprint(item, p.x, p.y).map(([x, y]) => px(x, y, p.z));
	});

	function inside(points: [number, number][], x: number, y: number): boolean {
		let hit = false;
		for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
			const [xi, yi] = points[i], [xj, yj] = points[j];
			if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
		}
		return hit;
	}

	/** How far a point is outside a polygon */
	function away(points: [number, number][], x: number, y: number): number {
		return Math.min(
			...points.map(([ax, ay], i) => {
				const [bx, by] = points[(i + 1) % points.length];
				const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
				return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
			})
		);
	}

	/** Which thing is pointed at. Without an exact hit, take the nearest within slack pixels: sticky notes are small, and fingers are thicker than a mouse. */
	function pick(x: number, y: number, slack: number): Piece | null {
		const front = [...pieces].sort((a, b) => b.rank - a.rank);
		for (const p of front) {
			if (p.cut) {
				const { o, ax, ay, dx, dy, s } = p.cut;
				if (objectAt(ax + (x - ax - dx) / s, ay + (y - ay - dy) / s)?.id === o.id) return p;
			}
			if (p.reach.some((f) => inside(f, x, y))) return p;
		}
		const near = front.map((p) => ({ p, d: Math.min(...p.reach.map((f) => away(f, x, y))) })).filter((n) => n.d <= slack);
		return near.length ? near.reduce((a, b) => (b.d < a.d ? b : a)).p : null;
	}

	/** When no thing is pointed at, is it the drawer or the board in the photo? */
	const background = (x: number, y: number) => {
		const kind = objectAt(x, y)?.kind;
		return kind === 'drawer' || kind === 'board' ? kind : null;
	};

	/** A few pixels in the window, as a length in the photo */
	const slack = (e: { pointerType: string }) => (e.pointerType === 'mouse' ? 8 : 20) * (toPhoto(1, 0)[0] - toPhoto(0, 0)[0]);

	let finger = { clientX: 0, clientY: 0, pointerType: 'mouse' };
	let dropped = false;
	function onpointerdown(e: PointerEvent) {
		dropped = false;
		if (e.button !== 0 || !e.isPrimary) return;
		const [x, y] = toPhoto(e.clientX, e.clientY);
		const p = pick(x, y, slack(e));
		if (!p) return;
		const at = plan.where.get(p.item.id)!;
		grabbed = { id: p.item.id, from: [x, y], base: px(at.x, at.y, at.z), items: plan.items, lx: 0, ly: 0, moving: false };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	const slides = $derived(sweeps && !!grabbed?.moving);
	$effect(() => {
		if (slides) return everyFrame((seconds) => edge?.(finger.clientX, finger.clientY, seconds) && carry(finger));
	});

	function onpointermove(e: PointerEvent) {
		const [x, y] = toPhoto(e.clientX, e.clientY);
		if (!grabbed) {
			if (e.pointerType === 'touch') return;
			hovered = pick(x, y, slack(e))?.item.id ?? background(x, y);
			return;
		}
		finger = { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType };
		carry(finger);
	}

	function carry(e: { clientX: number; clientY: number; pointerType: string }) {
		if (!grabbed) return;
		const [x, y] = toPhoto(e.clientX, e.clientY);
		const { id, from, base } = grabbed;
		// Just a click with a slight tremble; not a move
		if (!grabbed.moving && Math.hypot(x - from[0], y - from[1]) < slack(e) / 2) return;
		const u = base[0] + x - from[0], v = base[1] + y - from[1];
		plan.aim(id, cam, u, v);
		const at = plan.where.get(id)!;
		const [nx, ny] = px(at.x, at.y, at.z);
		grabbed = { ...grabbed, moving: true, lx: u - nx, ly: v - ny };
		// Dropping it on the open decoration box also puts it away
		overDrawer = background(x, y) === 'drawer' || document.elementsFromPoint(e.clientX, e.clientY).some((el) => el.matches('[data-takes-things]'));
	}

	function onpointerup() {
		if (!grabbed) return;
		if (grabbed.moving && overDrawer) plan.putAway(grabbed.id);
		dropped = true;
		grabbed = null;
		overDrawer = false;
	}

	/** The system interrupted the drag (a call, a gesture): put it back where it was */
	function onpointercancel() {
		if (grabbed) plan.items = grabbed.items;
		grabbed = null;
		overDrawer = false;
	}

	function onclick(e: MouseEvent) {
		if (dropped) {
			dropped = false; // Something was just put down; this is not a click on the drawer or the board behind it
			return;
		}
		const kind = background(...toPhoto(e.clientX, e.clientY));
		if (kind === 'board') onboard();
		else if (kind === 'drawer') onshelf();
	}

	// Where the arrow keys want to go: when something is in the way it stops beside it, but a few more presses put it on top
	let aim: { id: string; x: number; y: number } | null = null;
	function onkeydown(e: KeyboardEvent, id: string) {
		const step = e.shiftKey ? 4 : 1;
		const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
		if (by) {
			const { x, y } = aim?.id === id ? aim : plan.where.get(id)!;
			const [tx, ty] = clampToDesk(plan.items.find((o) => o.id === id)!, x + by[0], y + by[1]);
			aim = { id, x: tx, y: ty };
			plan.move(id, tx, ty);
		} else if (e.key === 'Delete' || e.key === 'Backspace') plan.putAway(id);
		else return;
		e.preventDefault();
	}

	const active = $derived(grabbed?.id ?? focused ?? hovered);
	$effect(() => {
		const piece = pieces.find((p) => p.item.id === active);
		const place = desk.objects.find((o) => o.kind === active);
		if (overDrawer) hint = null;
		else if (piece) hint = { text: plan.name(piece.item.id), x: piece.top[0] + (piece.held ? grabbed!.lx : 0), y: piece.top[1] + (piece.held ? grabbed!.ly : 0) };
		else if (place) hint = { text: place.kind === 'board' ? '布告欄' : '抽屜', x: (place.bbox[0] + place.bbox[2]) / 2, y: place.bbox[1] };
		else hint = null;
	});
	$effect(() => {
		beckon = { drawer: overDrawer || active === 'drawer' ? 'over' : grabbed?.moving ? 'ready' : undefined, board: active === 'board' ? 'over' : undefined, unhung: !plan.has(LIGHTS) || inHand.has(LIGHTS) };
	});
</script>

<picture>
	<source srcset="{desk.base}{tools.bare.avif}" type="image/avif" />
	<img class="bare" src="{desk.base}{tools.bare.webp}" alt="" style:left="{tools.bare.box[0]}px" style:top="{tools.bare.box[1]}px" draggable="false" />
</picture>

<div class="things" aria-hidden="true">
{#if landing}
	{const [x, y, w, h] = $derived(around(landing))}
	<svg class="landing" viewBox="{x} {y} {w} {h}" width={w} height={h} style:left="{x}px" style:top="{y}px"><polygon points={landing.join(' ')} /></svg>
{/if}
{#each pieces as p (p.item.id)}
	{const [x, y, w, h] = $derived(p.area)}
	<div
		class={['piece', { on: p.item.id === active, held: p.held, fading: overDrawer && p.held }]}
		style:left="{x}px"
		style:top="{y}px"
		style:width="{w}px"
		style:height="{h}px"
		style:z-index={p.held ? 200 + p.rank : p.rank}
		style:--wait="{p.rank * 45}ms"
		style:transform="translate({p.held ? grabbed!.lx : 0}px, {p.held ? grabbed!.ly : 0}px)"
	>
		<!-- The boxes go underneath: a side that something else hid in the photo does not become a hole when that is moved away -->
		<svg viewBox="{x} {y} {w} {h}" width={w} height={h}>
			{#each p.faces as f}<polygon points={f.points.join(' ')} fill={f.shade} />{/each}
			{#if p.string}
				<g class="string" style:--c={p.item.color}>
					<path d="M{p.string.map(([u, v]) => `${u} ${v - 7}`).join(' L')}" />
					{#each p.string as [u, v]}<ellipse cx={u} cy={v} rx="4.4" ry="5.2" />{/each}
				</g>
			{/if}
		</svg>
		{#if p.drawn}
			{const d = $derived(p.drawn)}
			<div class="drawn" style:left="{d.x - 48 * d.s - x}px" style:top="{d.y - 56 * d.s - y}px" style:width="{96 * d.s}px"><Miniature kind={p.item.kind} color={p.item.color} resting={!p.cut} /></div>
		{/if}
		{#if p.cut}
			{const [x0, y0, x1, y1] = $derived(p.cut.o.maskBox)}
			<div
				class="cut"
				style:left="{x0 - x}px"
				style:top="{y0 - y}px"
				style:width="{x1 - x0}px"
				style:height="{y1 - y0}px"
				style:transform-origin="{p.cut.ax - x0}px {p.cut.ay - y0}px"
				style:transform="translate({p.cut.dx}px, {p.cut.dy}px) scale({p.cut.s})"
				style:mask-image="url({desk.base}{p.cut.o.mask})"
				style:background-image={photo}
				style:background-size="{desk.size[0]}px {desk.size[1]}px"
				style:background-position="{-x0}px {-y0}px"
			></div>
		{/if}
		{#if p.moved && p.item.kind !== 'lights'}
			<span class={['strip', p.item.kind]} style:left="{p.top[0] - x}px" style:top="{p.top[1] - y}px" style:background={desk.tape}></span>
		{/if}
	</div>
{/each}
</div>

<!-- The mouse drags; the keyboard uses the buttons below -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
	class={['reach', { grabbing: grabbed, can: hovered, sweeps }]}
	{@attach keepsStill(() => grabbed !== null)}
	{onpointerdown}
	{onpointermove}
	{onpointerup}
	{onpointercancel}
	onpointerleave={() => (hovered = null)}
	{onclick}
></div>

<ul class="visually-hidden" aria-label="移動桌上的東西：方向鍵移動，按住 Shift 移動得更遠，Delete 收進抽屜">
	{#each plan.items as o (o.id)}
		<li><button type="button" onfocus={() => (focused = o.id)} onblur={() => (focused = aim = null)} onkeydown={(e) => onkeydown(e, o.id)}>{plan.name(o.id)}</button></li>
	{/each}
	<li><button type="button" onfocus={() => (focused = 'drawer')} onblur={() => (focused = null)} onclick={onshelf}>從抽屜拿東西出來擺</button></li>
	<li><button type="button" onfocus={() => (focused = 'board')} onblur={() => (focused = null)} onclick={onboard}>到布告欄移動便條紙</button></li>
</ul>

<style>
	.bare {
		position: absolute;
		display: block;
		pointer-events: none;
	}
	.things {
		position: absolute;
		inset: 0;
		isolation: isolate;
		pointer-events: none;
	}
	.landing {
		position: absolute;
		overflow: visible;
		z-index: 100;
		filter: blur(1.5px);
	}
	.landing polygon {
		fill: rgb(45 32 20 / 0.34);
	}
	.piece {
		position: absolute;
		filter: drop-shadow(1px 3px 3px rgb(40 28 16 / 0.28));
		transition:
			filter 160ms ease,
			opacity 160ms ease,
			transform 180ms var(--ease-out),
			scale 200ms var(--ease-out);
		/* When the tape is picked up, the things on the desk float up briefly: they can all be moved now */
		animation: float-up 760ms var(--wait) ease-in-out;
	}
	@keyframes float-up {
		45% {
			translate: 0 -9px;
			filter: drop-shadow(0 0 0.7px #fffdf8) drop-shadow(0 0 7px rgb(255 249 236 / 0.7)) drop-shadow(1px 13px 9px rgb(40 28 16 / 0.3));
		}
	}
	.piece.held {
		transition:
			opacity 160ms ease,
			scale 200ms var(--ease-out);
	}
	.piece.on {
		filter: drop-shadow(0 0 0.7px #fffdf8) drop-shadow(0 0 0.7px #fffdf8) drop-shadow(0 0 7px rgb(255 249 236 / 0.7)) drop-shadow(1px 6px 7px rgb(40 28 16 / 0.36));
	}
	/* Above the drawer: smaller and see-through, as if about to go in */
	.piece.fading {
		opacity: 0.55;
		scale: 0.8;
	}
	.cut {
		position: absolute;
		mask-size: 100% 100%;
		mask-repeat: no-repeat;
	}
	.drawn {
		position: absolute;
	}
	.string path {
		fill: none;
		stroke: #a8998a;
		stroke-width: 1.3;
	}
	.string ellipse {
		fill: color-mix(in srgb, var(--c) 40%, white);
		filter: drop-shadow(0 0 3px var(--c)) drop-shadow(0 0 8px var(--c));
	}
	.piece > svg {
		position: absolute;
		inset: 0;
	}
	.piece polygon {
		stroke: rgb(45 32 20 / 0.18);
		stroke-width: 0.6;
		stroke-linejoin: round;
	}
	/* Things that were moved carry a short piece of washi tape */
	.strip {
		position: absolute;
		width: 30px;
		height: 10px;
		margin: -4px 0 0 -15px;
		opacity: 0.88;
		transform: rotate(-7deg);
	}
	/* Sticky notes are small, so their tape is smaller too and does not cover half of them */
	.strip.sticky {
		width: 16px;
		height: 6px;
		margin: -3px 0 0 -8px;
	}
	.reach {
		position: absolute;
		inset: 0;
		touch-action: none;
	}
	.reach.sweeps {
		touch-action: pan-x pan-y pinch-zoom;
	}
	.reach.can {
		cursor: grab;
	}
	.reach.grabbing {
		cursor: grabbing;
	}
</style>

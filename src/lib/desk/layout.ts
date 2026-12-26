import { DECOR, HOOK, type DecorKind } from './decor.ts';

/**
 * How things are arranged on the desk. Shared by the browser (the owner dragging with the tape) and the server (checking what is saved).
 * Units are real-world cm, in the same coordinates as the scene file: the origin is on the floor below the middle of the desk's front, x to the right, y towards the wall, z up.
 */
export interface Item {
	id: string;
	kind: 'book' | 'album' | 'sticky' | DecorKind;
	/** Width, depth, height (sticky notes have no height) */
	size: number[];
	/** Position on the desk; when stacked on something, the offset from the thing below */
	pos: [number, number];
	rot: number;
	on?: string;
	color: string;
}

export interface Placed {
	x: number;
	y: number;
	z: number;
	top: number;
}

/** The camera: a 3×4 matrix that turns cm into photo pixels (written out when rendering). */
export type Camera = number[][];

export const DESK_TOP = 75;
const DESK = { x0: -60, x1: 60, y0: 1, y1: 58 };

/** Hangs on the wall and takes no room on the desk */
const hangs = (o: Item) => o.kind === 'lights';
/** Whether other things can be stacked on top: not on decorations */
const holds = (o: Item) => !(o.id in DECOR);

const height = (o: Item) => (o.kind === 'sticky' ? 0.04 : o.size[2]);

/** Where each thing really is; computed the same way as place() in render_scene.py. */
export function absolute(items: Item[]): Map<string, Placed> {
	const byId = new Map(items.map((o) => [o.id, o]));
	const out = new Map<string, Placed>();
	const visit = (o: Item, depth: number): Placed => {
		const done = out.get(o.id);
		if (done) return done;
		if (hangs(o)) {
			const hung = { x: 0, y: HOOK.y, z: HOOK.z - o.size[2], top: HOOK.z };
			out.set(o.id, hung);
			return hung;
		}
		const below = o.on && depth < items.length ? byId.get(o.on) : undefined;
		const b = below ? visit(below, depth + 1) : { x: 0, y: 0, top: DESK_TOP };
		const p = { x: b.x + o.pos[0], y: b.y + o.pos[1], z: b.top, top: b.top + height(o) };
		out.set(o.id, p);
		return p;
	};
	for (const o of items) visit(o, 0);
	return out;
}

/** This thing, plus everything stacked on it. */
export function stackFrom(items: Item[], id: string): Set<string> {
	const group = new Set([id]);
	for (let grew = true; grew; ) {
		grew = false;
		for (const o of items) if (o.on && group.has(o.on) && !group.has(o.id)) grew = !!group.add(o.id);
	}
	return group;
}

type Point = [number, number];

export function footprint(o: Item, x: number, y: number, shrink = 0): Point[] {
	const a = (o.rot * Math.PI) / 180;
	const w = o.size[0] / 2 - shrink, d = o.size[1] / 2 - shrink;
	return ([[-w, -d], [w, -d], [w, d], [-w, d]] as Point[]).map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);
}

/** Whether two rotated rectangles overlap (separating axis test). */
function overlap(a: Point[], b: Point[]): boolean {
	for (const shape of [a, b])
		for (let i = 0; i < 2; i++) {
			const nx = shape[i + 1][1] - shape[i][1], ny = shape[i][0] - shape[i + 1][0];
			const span = (s: Point[]) => s.map(([x, y]) => x * nx + y * ny);
			const p = span(a), q = span(b);
			if (Math.max(...p) <= Math.min(...q) || Math.max(...q) <= Math.min(...p)) return false;
		}
	return true;
}

const round = (v: number) => Math.round(v * 10) / 10;

/** The whole thing must stay on the desk top. */
export function clampToDesk(o: Item, x: number, y: number): Point {
	const c = footprint(o, 0, 0);
	const hw = Math.max(...c.map((p) => p[0])), hd = Math.max(...c.map((p) => p[1]));
	return [Math.min(DESK.x1 - hw, Math.max(DESK.x0 + hw, x)), Math.min(DESK.y1 - hd, Math.max(DESK.y0 + hd, y))];
}

/** The overlap area of two convex polygons (counter-clockwise): clip a with each side of b. */
function sharedArea(a: Point[], b: Point[]): number {
	let left = a;
	for (let i = 0; i < b.length && left.length; i++) {
		const [px, py] = b[i], [qx, qy] = b[(i + 1) % b.length];
		const side = ([x, y]: Point) => (qx - px) * (y - py) - (qy - py) * (x - px);
		left = left.flatMap((p, k): Point[] => {
			const q = left[(k + 1) % left.length], s = side(p), t = side(q);
			const cross: Point[] = s * t < 0 ? [[p[0] + ((q[0] - p[0]) * s) / (s - t), p[1] + ((q[1] - p[1]) * s) / (s - t)]] : [];
			return s >= 0 ? [p, ...cross] : cross;
		});
	}
	return Math.abs(left.reduce((sum, p, i) => sum + p[0] * left[(i + 1) % left.length][1] - left[(i + 1) % left.length][0] * p[1], 0)) / 2;
}

/** It only counts as stacked when the overlap exceeds this share of the smaller thing; if just an edge touches, it goes beside. */
const RESTS = 0.45;

/** Puts a thing at (x, y): stacked if there is enough support below, moved beside if it only touches an edge, otherwise flat on the desk. */
export function putAt(items: Item[], id: string, x: number, y: number): Item[] {
	const o = items.find((i) => i.id === id);
	if (!o || hangs(o)) return items;
	const group = stackFrom(items, id);
	const where = absolute(items);
	const tall = Math.max(...[...group].map((g) => where.get(g)!.top)) - where.get(id)!.z;
	const others = items.filter((i) => !group.has(i.id) && !hangs(i)).map((i) => {
		const p = where.get(i.id)!;
		return { i, p, shape: footprint(i, p.x, p.y), area: i.size[0] * i.size[1] };
	});
	type Other = (typeof others)[number];
	const highest = (list: Other[]) => list.reduce<Other | null>((best, n) => (!best || n.p.top > best.p.top ? n : best), null);

	/** Placed here, what it would lie on, and what it would bump into */
	const look = (x: number, y: number) => {
		const mine = footprint(o, x, y, 0.1);
		const touching = others.filter((n) => overlap(mine, n.shape));
		// Sticky notes are flat, so covering a corner is fine
		const under = highest(touching.filter((n) => holds(n.i) && (n.i.kind === 'sticky' || sharedArea(mine, n.shape) >= RESTS * Math.min(n.area, o.size[0] * o.size[1]))));
		const z = under?.p.top ?? DESK_TOP;
		return { x, y, under, touching, bumps: touching.filter((n) => n.i.kind !== 'sticky' && n.p.top > z + 0.01 && n.p.z < z + tall) };
	};

	/** Moves it sideways until it just clears n, trying each of the four directions (the sides of both things) */
	const beside = (x: number, y: number, n: Other): Point[] => {
		const mine = footprint(o, x, y);
		return [mine, n.shape].flatMap((shape) =>
			[0, 1].flatMap((k) => {
				const nx = shape[k + 1][1] - shape[k][1], ny = shape[k][0] - shape[k + 1][0], len = Math.hypot(nx, ny);
				const span = (s: Point[]) => s.map(([u, v]) => (u * nx + v * ny) / len);
				const p = span(mine), q = span(n.shape);
				return [Math.max(...q) - Math.min(...p) + 0.2, Math.min(...q) - Math.max(...p) - 0.2].map((d) => clampToDesk(o, x + (d * nx) / len, y + (d * ny) / len));
			})
		);
	};

	const [ax, ay] = clampToDesk(o, x, y);
	const far = (p: { x: number; y: number }) => Math.hypot(p.x - ax, p.y - ay);
	let spot = look(ax, ay);
	const wanted = spot;
	for (let tries = 0; spot.bumps.length && tries < 4; tries++) {
		const options = spot.bumps.flatMap((n) => beside(spot.x, spot.y, n)).map((p) => look(...p)).sort((a, b) => far(a) - far(b));
		spot = options.find((s) => !s.bumps.length) ?? options[tries % options.length];
	}
	// No room beside it (or only far away): stack it on the highest of the things it touches
	const pile = highest(wanted.touching.filter((n) => holds(n.i)));
	if (pile && (spot.bumps.length || far(spot) > Math.max(o.size[0], o.size[1]))) spot = { ...wanted, under: pile };

	const base = spot.under?.p ?? { x: 0, y: 0 };
	const moved: Item = { ...o, pos: [round(spot.x - base.x), round(spot.y - base.y)], on: spot.under?.i.id };
	return items.map((i) => (i.id === id ? moved : i));
}

/** Where it lands when its bottom centre is at (u, v) in the photo: search from the highest surface down; the first that holds it is the one that seems to be pointed at. */
export function putUnder(items: Item[], id: string, cam: Camera, u: number, v: number): Item[] {
	const group = stackFrom(items, id);
	const stands = new Set(items.filter((i) => holds(i) && !group.has(i.id)).map((i) => i.id));
	const levels = [...absolute(items)].filter(([i]) => stands.has(i)).map(([, p]) => p.top);
	for (const z of [...new Set(levels)].sort((a, b) => b - a)) {
		const next = putAt(items, id, ...unproject(cam, u, v, z));
		if (Math.abs(absolute(next).get(id)!.z - z) < 0.01) return next;
	}
	return putAt(items, id, ...unproject(cam, u, v));
}

/** Takes a thing off the desk; whatever was stacked on it drops down. */
export function takeAway(items: Item[], id: string): Item[] {
	const where = absolute(items);
	const above = items.filter((o) => o.on === id).map((o) => o.id);
	let rest = items.filter((o) => o.id !== id).map((o) => (o.on === id ? { ...o, on: undefined, pos: [where.get(o.id)!.x, where.get(o.id)!.y] as Point } : o));
	for (const a of above) rest = putAt(rest, a, where.get(a)!.x, where.get(a)!.y);
	return rest;
}

/** A free spot on the desk that fits it, searching from front to back and from the middle outwards; null if there is none. */
export function freeSpot(items: Item[], o: Item): Point | null {
	const where = absolute(items);
	const taken = items.filter((i) => !hangs(i)).map((i) => footprint(i, where.get(i.id)!.x, where.get(i.id)!.y, -0.8));
	for (let y = DESK.y0; y <= DESK.y1; y += 3)
		for (let k = 0; k <= 40; k++) {
			const x = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3;
			const [cx, cy] = clampToDesk(o, x, y);
			if (Math.abs(cx - x) > 0.01 || Math.abs(cy - y) > 3) continue;
			const mine = footprint(o, cx, cy);
			if (!taken.some((t) => overlap(mine, t))) return [round(cx), round(cy)];
		}
	return null;
}

/** How high a stack may get (cm); any higher would hide what is behind it */
const TALLEST = 10;

/** Puts a new thing on the desk: in a free spot if there is one, otherwise on a book or an album, lowest stack first, then the largest. null if nothing works. */
export function addToDesk(items: Item[], o: Item): Item[] | null {
	const fresh: Item = { ...o, on: undefined, pos: [0, 0] };
	if (hangs(o)) return [...items, fresh];
	// Decorations have a usual place, and go there if it is free
	const home = DECOR[o.id]?.at;
	if (home) {
		const next = putAt([...items, fresh], o.id, ...home), at = next.at(-1)!;
		if (!at.on && Math.hypot(at.pos[0] - home[0], at.pos[1] - home[1]) < 6) return next;
	}
	const spot = freeSpot(items, fresh);
	if (spot) return [...items, { ...fresh, pos: spot }];
	const where = absolute(items);
	const bases = items
		.filter((i) => i.kind !== 'sticky' && holds(i) && !items.some((n) => n.on === i.id) && where.get(i.id)!.top + height(o) - DESK_TOP <= TALLEST)
		.sort((a, b) => where.get(a.id)!.top - where.get(b.id)!.top || b.size[0] * b.size[1] - a.size[0] * a.size[1]);
	for (const b of bases) {
		const next = putAt([...items, fresh], o.id, where.get(b.id)!.x, where.get(b.id)!.y);
		if (next.at(-1)!.on === b.id) return next;
	}
	return null;
}

/** The pixel in the photo for a position in cm; w is the distance from the camera, used to scale things by distance. */
export function project(cam: Camera, x: number, y: number, z: number): { x: number; y: number; w: number } {
	const [u, v, w] = cam.map((r) => r[0] * x + r[1] * y + r[2] * z + r[3]);
	return { x: u / w, y: v / w, w };
}

/** Where a point of the photo falls on the horizontal plane at height z. */
export function unproject(cam: Camera, u: number, v: number, z = DESK_TOP): Point {
	v = Math.max(v, project(cam, 0, DESK.y1, z).y); // When pointing at the wall, treat it as the very back of the desk
	const row = (r: number[], k: number) => [0, 1, 2, 3].map((i) => r[i] - k * cam[2][i]);
	const a = row(cam[0], u), b = row(cam[1], v);
	const e = -(a[2] * z + a[3]), f = -(b[2] * z + b[3]);
	const det = a[0] * b[1] - a[1] * b[0];
	return [(e * b[1] - a[1] * f) / det, (a[0] * f - e * b[0]) / det];
}

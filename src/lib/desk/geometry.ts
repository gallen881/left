import type { Quad } from './types';

export interface Fit {
	scale: number;
	x: number;
	y: number;
}

/**
 * Fits a w×h photo into the window: as full as possible (cover), without cutting off the important area keep
 * (the board, the desk and the drawers). Any side left empty is filled by an enlarged, blurred copy of the photo behind it.
 */
/**
 * How the photo fits into the window. The photo is larger than the composed frame (extra wall and floor were rendered around it):
 * normally the frame just covers the window; when the window's proportions are very different, show a bit more of the surroundings so that keep (everything) stays in view;
 * only when even the whole photo cannot cover the window without losing keep does the photo become smaller than the window (with feathered edges).
 */
export function fit(
	vw: number,
	vh: number,
	w: number,
	h: number,
	frame: [number, number, number, number],
	keep: [number, number, number, number]
): Fit {
	const [fx0, fy0, fx1, fy1] = frame;
	const kx0 = Math.max(0, keep[0]);
	const ky0 = Math.max(0, keep[1]);
	const kx1 = Math.min(w, keep[2]);
	const ky1 = Math.min(h, keep[3]);
	const fitsKeep = Math.min(vw / (kx1 - kx0), vh / (ky1 - ky0));
	const coversPhoto = Math.max(vw / w, vh / h);
	let scale = Math.min(Math.max(vw / (fx1 - fx0), vh / (fy1 - fy0)), fitsKeep);
	if (scale < coversPhoto) scale = Math.min(coversPhoto, fitsKeep);
	return {
		scale,
		x: place(vw, scale, kx0, kx1, w, (fx0 + fx1) / 2),
		y: place(vh, scale, ky0, ky1, h, (fy0 + fy1) / 2)
	};
}

function place(v: number, scale: number, lo: number, hi: number, full: number, centre: number): number {
	let t = v / 2 - centre * scale;
	if (full * scale >= v) t = Math.min(0, Math.max(v - full * scale, t));
	else t = (v - full * scale) / 2;
	// Everything must stay in view: the left (top) edge not below 0, the right (bottom) edge not beyond the window
	return Math.min(v - hi * scale, Math.max(-lo * scale, t));
}

/** Smaller than this, the things in the photo are hard to make out and to hit with a finger */
export const SMALLEST = 0.6;

/** track: the size of the area the photo slides in; the window itself when everything fits */
export interface Framing extends Fit {
	track: [number, number];
	sweeps: boolean;
}

/**
 * The same as fit, except on phones: for work that needs room there (reading the notes, arranging things) the photo fills the short way and slides along the long way.
 * beyond: a little more wall at the right-hand end, for what hangs there.
 */
export function frameIn(vw: number, vh: number, w: number, h: number, frame: [number, number, number, number], [kx0, ky0, kx1, ky1]: [number, number, number, number], beyond = 0): Framing {
	const still = fit(vw, vh, w, h, frame, [kx0, ky0, kx1, ky1]);
	if (still.scale >= SMALLEST) return { ...still, track: [vw, vh], sweeps: false };
	const keep: [number, number, number, number] = [Math.max(0, kx0), Math.max(0, ky0), Math.min(w, kx1 + beyond), Math.min(h, ky1)];
	return slide(vw, vh, w, h, keep, Math.min(1, Math.max(vw / (keep[2] - keep[0]), vh / (keep[3] - keep[1]))));
}

/** The photo at this size, sliding from one end of keep to the other and no further, so nobody gets lost on an empty wall. */
export function slide(vw: number, vh: number, w: number, h: number, [x0, y0, x1, y1]: [number, number, number, number], scale: number): Framing {
	const along = (v: number, lo: number, hi: number, full: number): [number, number] =>
		(hi - lo) * scale > v + 1 ? [-lo * scale, (hi - lo) * scale] : [place(v, scale, lo, hi, full, (lo + hi) / 2), v];
	const [x, across] = along(vw, x0, x1, w);
	const [y, down] = along(vh, y0, y1, h);
	return { scale, x, y, track: [across, down], sweeps: true };
}

export const fitTransform = (f: Fit) => `translate(${f.x}px, ${f.y}px) scale(${f.scale})`;

/**
 * Perspective fit: puts a w×h plane (the cork that the notes are on) onto the four corners of the board in the photo.
 * Returns a CSS matrix3d; transform-origin must be 0 0.
 */
export const planeToQuad = (w: number, h: number, q: Quad): string =>
	warp([[0, 0], [w, 0], [w, h], [0, h]], q);

type M3 = [number, number, number, number, number, number, number, number, number];

/** The projection matrix from the unit square to a quadrilateral (top left, top right, bottom right, bottom left). */
function squareToQuad(q: Quad): M3 {
	const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
	const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
	const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
	let g = 0, h = 0;
	if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
		const den = dx1 * dy2 - dx2 * dy1;
		g = (sx * dy2 - dx2 * sy) / den;
		h = (dx1 * sy - sx * dy1) / den;
	}
	return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

function mul(a: M3, b: M3): M3 {
	const r = new Array(9).fill(0) as M3;
	for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
	return r;
}

function inv(m: M3): M3 {
	const [a, b, c, d, e, f, g, h, i] = m;
	const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
	const det = a * A + b * B + c * C;
	return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}

/**
 * Maps the quadrilateral from in the photo exactly onto the quadrilateral to on screen (the whole photo is warped in perspective with it).
 * On the way to the board, the board in both photos coincides in every frame, as if the camera really moved in.
 */
export function warp(from: Quad, to: Quad): string {
	const m = mul(squareToQuad(to), inv(squareToQuad(from)));
	const n = m.map((v) => v / m[8]);
	return `matrix3d(${[n[0], n[3], 0, n[6], n[1], n[4], 0, n[7], 0, 0, 1, 0, n[2], n[5], 0, 1].map((v) => +v.toFixed(9)).join(',')})`;
}

/** Where a point inside the quadrilateral from ends up in the quadrilateral to. */
export function mapPoint(from: Quad, to: Quad, [x, y]: [number, number]): [number, number] {
	const m = mul(squareToQuad(to), inv(squareToQuad(from)));
	const w = m[6] * x + m[7] * y + m[8];
	return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

/** Where a quadrilateral in photo coordinates is on screen after fit. */
export const onScreen = (q: Quad, f: Fit): Quad => q.map(([x, y]) => [f.x + x * f.scale, f.y + y * f.scale]) as Quad;

export const lerpQuad = (a: Quad, b: Quad, t: number): Quad =>
	a.map(([x, y], i) => [x + (b[i][0] - x) * t, y + (b[i][1] - y) * t]) as Quad;

export const shifted = (q: Quad, dx: number, dy: number): Quad => q.map(([x, y]) => [x + dx, y + dy]) as Quad;

/**
 * How film works: how bright the light is, and what colour it develops into. Shared by the browser preview and the render script.
 * film is Blender's display lookup table: 48 slices of 48×48 in a row, where every axis is brightness on a log scale.
 */
export const FILM = 48;
export const FILM_GAIN = 1024;
export const FILM_SPAN = Math.log2(FILM_GAIN * 64 + 1);
/** Film stores the 2.5th root of each light's brightness, which keeps the gradation in the shadows */
export const LIGHT_GAMMA = 2.5;

type RGB = [number, number, number];

/** Turns linear light into the colour on screen (0 to 255). pixels is the film image, channels is how many numbers a pixel has. */
export function expose(pixels: ArrayLike<number>, channels: number, light: RGB): RGB {
	const at = light.map((v) => (Math.min(1, Math.log2(Math.max(0, v) * FILM_GAIN + 1) / FILM_SPAN) * (FILM - 1)));
	const low = at.map((v) => Math.min(FILM - 2, Math.floor(v)));
	const out: RGB = [0, 0, 0];
	for (let corner = 0; corner < 8; corner++) {
		const step = [corner & 1, (corner >> 1) & 1, corner >> 2];
		const share = step.reduce((s, up, i) => s * (up ? at[i] - low[i] : 1 - at[i] + low[i]), 1);
		const [r, g, b] = low.map((v, i) => v + step[i]);
		for (let c = 0; c < 3; c++) out[c] += share * pixels[(g * FILM * FILM + b * FILM + r) * channels + c];
	}
	return out;
}

/**
 * The notes on the board are page elements, not part of the photo: how much darker a white sheet is under this light than in the morning, and what tint it has.
 * paper: the brightness of white paper under each light (white, strength 1). Returns the colour to multiply by; white in the morning.
 */
export function paperTint(film: (light: RGB) => RGB, paper: RGB[], now: { gains: RGB[]; exposure: number }, morning: { gains: RGB[]; exposure: number }): string {
	const seen = ({ gains, exposure }: { gains: RGB[]; exposure: number }) =>
		film([0, 1, 2].map((c) => 2 ** exposure * paper.reduce((sum, p, g) => sum + p[c] * gains[g][c], 0)) as RGB);
	const [a, b] = [seen(now), seen(morning)];
	return '#' + a.map((v, c) => Math.round(255 * Math.min(1, v / Math.max(1, b[c]))).toString(16).padStart(2, '0')).join('');
}

/**
 * The small things in the decoration box: not content, not clickable for visitors, just nice to look at. Shared by the browser, the server and the render script.
 * To add a decoration: add an entry here, model it in render_scene.py, and draw its small picture in Miniature.svelte.
 */
import type { Look, Material } from './looks';

export type DecorKind = 'lights' | 'box' | 'ball';

interface Decor {
	kind: DecorKind;
	name: string;
	/** Width, depth, height (cm); for the string lights, the height is how far the middle hangs down */
	size: [number, number, number];
	/** Where it goes the first time it is taken out */
	at: [number, number];
	rot: number;
	look: Look;
	/** Which materials it can have, three at most */
	kinds: Material[];
}

export const LIGHTS = 'decor-lights';
export const DECOR: Record<string, Decor> = {
	[LIGHTS]: { kind: 'lights', name: '小燈串', size: [112, 2, 4.8], at: [0, 0], rot: 0, look: { color: '#ffd9a8', material: 'glow' }, kinds: ['glow'] },
	'decor-box': { kind: 'box', name: '小盒子', size: [9, 9, 10], at: [33, 48], rot: -9, look: { color: '#f5c6d0', material: 'paint' }, kinds: ['paint', 'cloth', 'oak'] },
	'decor-ball': { kind: 'ball', name: '圓球', size: [10, 10, 10], at: [48, 46], rot: 0, look: { color: '#f7f4f1', material: 'paint' }, kinds: ['paint', 'oak', 'brass'] }
};

/** The string lights hang on the wall along the top of the board and take no room on the desk. y is how close to the wall, z how high the nails at both ends are; same as in render_scene.py. */
export const HOOK = { y: 58, z: 167.4 };
/** How many lamps are on a string */
const BULBS = 23;
/** Where each lamp is (cm) */
export const bulbs = ([w, , sag]: number[]): [number, number, number][] =>
	Array.from({ length: BULBS }, (_, i) => {
		const t = i / (BULBS - 1);
		return [w * (t - 0.5), HOOK.y, HOOK.z - sag * Math.sin(Math.PI * t)];
	});

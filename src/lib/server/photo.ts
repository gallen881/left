// Reshooting: after things on the desk change, Blender renders the desk photos again on the server.
// One at a time. If the desk changes meanwhile, the photo being taken is out of date, so stop and start over. Until it is done, everyone sees the previous one.
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { PhotoStatus } from '#lib/desk/types.ts';
import { DATA_DIR } from './db';
import { readScene, type Scene } from './scene';

const RENDERS = path.join(DATA_DIR, 'renders');
const TYPICAL_SECONDS = 1200;
/** How many times longer it takes when the light follows the clock: every lamp is shot apart, and every photo printed five times */
const WHOLE_DAY = 1.8;

/** scene: which desk is being shot */
let shooting: { child: ChildProcess; startedAt: number; scene: string } | null = null;
let failed = false;

process.once('exit', () => shooting?.child.kill());

/** The current photo, and the desk it was taken of. */
function live(): { version: string; seconds: number; scene: Scene } | null {
	try {
		const { version } = JSON.parse(readFileSync(path.join(RENDERS, 'current.json'), 'utf8'));
		const read = (file: string) => JSON.parse(readFileSync(path.join(RENDERS, version, file), 'utf8'));
		return { version, seconds: read('manifest.json').seconds ?? TYPICAL_SECONDS, scene: read('scene.json') };
	} catch {
		return null;
	}
}

/** Roughly how many seconds a reshoot takes, judging by how long the last one took. */
function expected(now = live(), scene = readScene()): number {
	const longer = Number(!!scene.light.clock) - Number(!!now?.scene.light.clock);
	return (now?.seconds ?? TYPICAL_SECONDS) * WHOLE_DAY ** longer;
}

export const photoMinutes = () => Math.ceil(expected() / 60);

export const photographedScene = () => live()?.scene ?? null;

/** The parts that affect the photo, with sorted keys, so the same desk always gives the same string. */
const visible = ({ stored: _, note: __, ...scene }: Scene) =>
	JSON.stringify(scene, (_key, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

export function photoStatus(): PhotoStatus {
	const now = live();
	const version = now?.version ?? null;
	if (shooting) {
		const total = expected(now), spent = (Date.now() - shooting.startedAt) / 1000;
		return { state: 'shooting', minutes: Math.max(1, Math.ceil((total - spent) / 60)), progress: Math.min(0.96, spent / total), version };
	}
	if (failed) return { state: 'failed', version };
	return { state: now && visible(now.scene) === visible(readScene()) ? 'fresh' : 'stale', version };
}

export function takePhoto() {
	const scene = visible(readScene());
	if (shooting) {
		if (shooting.scene === scene) return;
		shooting.child.kill();
	}
	failed = false;
	const child = spawn(process.execPath, [path.resolve('scripts/render.mjs')], {
		env: { ...process.env, DATA_DIR },
		stdio: ['ignore', 'ignore', 'pipe']
	});
	shooting = { child, startedAt: Date.now(), scene };
	let log = '';
	child.stderr.on('data', (chunk) => (log = (log + chunk).slice(-4000)));
	const done = (ok: boolean) => {
		if (shooting?.child !== child) return;
		shooting = null;
		failed = !ok;
		if (!ok) console.error('Taking a new photo failed:\n' + log);
	};
	child.once('error', (e) => {
		log += e;
		done(false);
	});
	child.once('close', (code) => done(code === 0));
}

// The site is shutting down: stop the shoot too, so it does not go on in the background and later overwrite a photo taken after the restart
process.once('sveltekit:shutdown', () => {
	shooting?.child.kill();
});

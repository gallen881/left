#!/usr/bin/env node
// Render the desk scene with Blender, then publish it for visitors.
//
//   node scripts/render.mjs [--scene file] [--samples 32] [--res 1440x900] [--all] [--keep-raw]
//
// Pictures whose part of the scene has not changed are reused from the live version;
// --all renders everything anyway.
//
// When the light follows the clock, Blender shoots every photo once with each light apart, and prints it in the light
// of five times of day. The file names then end in the time (desk-dusk.avif), and the site picks the ones for now.
//
// Blender writes raw PNGs and a raw manifest; this script turns them into
// AVIF/WebP images, a tiny blurred placeholder, one alpha mask per clickable
// object (blurred to match the photo's depth of field), a small hit map for
// pointer hit-testing, and manifest.json. The new version only goes live when
// everything succeeded: data/renders/current.json is replaced atomically, so
// visitors keep seeing the previous version until then.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import sharp from 'sharp';
import { boardLightMap } from './lightmap.mjs';
import { expose, LIGHT_GAMMA, paperTint } from '../src/lib/desk/film.ts';
import { LIGHTS } from '../src/lib/desk/decor.ts';
import { across, dayOf, FIRST, gains, GROUPS, LAMP, lin, suns, TIMES } from '../src/lib/desk/light.ts';
import { kindsOf, PLACES, readLooks } from '../src/lib/desk/looks.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? path.join(ROOT, 'data'));
const RENDERS = path.join(DATA_DIR, 'renders');
const KEEP_VERSIONS = 3;
/** How each photo is made. Add one when the code in render_scene.py that affects it changes, so old photos are not reused. */
const LOOK = { desk: 1, tools: 6, board: 1, bare: 1, unhung: 1, proof: 4 };
// The same desk for phones held upright
Object.assign(LOOK, { tall: 1, 'tall-tools': 3 });
const FILES = { desk: ['desk.avif', 'desk.webp', 'desk-soft.webp'], tools: ['tools.avif', 'tools.webp'], board: ['board.avif', 'board.webp', 'light-board.png'], bare: ['bare.avif', 'bare.webp'], unhung: ['unhung.avif', 'unhung.webp'], proof: ['proof-light.webp', 'proof-share.webp', 'proof-parts.png', 'proof-grain.webp', 'proof-film.png'] };
for (const name of ['tall', 'tall-tools']) FILES[name] = [`${name}.avif`, `${name}.webp`];

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 ? argv[i + 1] : fallback;
};
const sceneFile = path.resolve(
	opt('scene', existsSync(path.join(DATA_DIR, 'scene.json')) ? path.join(DATA_DIR, 'scene.json') : path.join(ROOT, 'scene', 'default.json'))
);
const samples = opt('samples', process.env.RENDER_SAMPLES ?? '32');
const res = opt('res', '1440x900');
const blender =
	process.env.BLENDER ?? (existsSync('/opt/blender/blender') ? '/opt/blender/blender' : 'blender');
const denoise = process.env.BLENDER_DENOISE ?? '1';
// auto: a graphics card if one works, otherwise the CPU. Or name one: cpu, cuda, optix, hip, oneapi, metal
const device = opt('device', process.env.RENDER_DEVICE || 'auto');
/** What Blender prints when the graphics card is in trouble */
const CARD_TROUBLE = /(CUDA|OptiX|HIP|oneAPI|Metal)\S* (error|failed)|(CUDA|OPTIX|HIP)_ERROR|out of (GPU|memory)|Failed to (load|create|build|execute) .*(kernel|queue|CUDA|OptiX|HIP|oneAPI|Metal)/i;
/** Which device was really used this time, and its first error */
let used = 'CPU', trouble = null;

const version = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '');
const outDir = path.join(RENDERS, version);
const rawDir = path.join(outDir, 'raw');

let child;
process.once('SIGTERM', () => {
	child?.kill();
	process.exit(143);
});

function run(cmd, args) {
	return new Promise((resolve, reject) => {
		child = spawn(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
		let log = '';
		const keep = (line) => {
			log = (log + line + '\n').slice(-20000);
			if (/^(RENDERED|DONE|DEVICE)/.test(line)) console.log(line);
			if (line.startsWith('DEVICE')) {
				// A message from the card tried before must not count against the next one
				used = line.match(/^DEVICE (?:trying|using) (.+)/)?.[1] ?? used;
				trouble = null;
			} else if (CARD_TROUBLE.test(line)) trouble ??= line.trim();
		};
		for (const input of [child.stdout, child.stderr]) createInterface({ input }).on('line', keep);
		child.on('close', (code) =>
			code === 0 && log.includes('DONE') && !(trouble && used !== 'CPU') ? resolve() : reject(new Error(`Blender failed (${code}):\n${log}`))
		);
	});
}

const t0 = Date.now();
os.setPriority(10); // Blender inherits this: the website goes first while rendering
await fs.mkdir(rawDir, { recursive: true });
// Save this version's own copy of the scene first; rendering and post-processing both read it, so changes the owner makes meanwhile cannot get mixed in
const scene = JSON.parse(await fs.readFile(sceneFile, 'utf8'));
const sceneCopy = path.join(outDir, 'scene.json');
await fs.writeFile(sceneCopy, JSON.stringify(scene, null, '\t'));

// Which parts of the scene each photo can see; if they are identical to the live version, the photo is reused
const { light, room, board, desk, toolDrawer, ...things } = scene;
/** The light at each time of day, if it follows the clock */
const day = dayOf(light);
const lit = day ?? light;
/** The names of the prints of one photo: a single one, or one for each time */
const PRINTS = day ? TIMES.map((time) => `-${time}`) : [''];
/** The file of one print: ('desk.avif', '-dusk') is desk-dusk.avif */
const named = (file, print) => file.replace(/(\.\w+)?$/, `${print}$1`);
// The film behind the paint and light previews: each lamp is shot on its own, so changing the light does not need a new one
const ask = {
	suns: suns(),
	lamp: LAMP,
	kinds: Object.fromEntries([...Object.keys(PLACES).map((id) => [id, kindsOf(id)]), ...scene.objects.map((o) => [o.id, kindsOf(o.id, o.kind)])])
};
// The string lights light up the board. They are left out when not hung, so that older photos can still be reused
const string = readLooks(scene)[LIGHTS];
const hung = string ? [string] : [];
const seen = {
	desk: [lit, room, board, desk, toolDrawer, things.drawer, things.objects],
	tools: [lit, room, desk, toolDrawer, things.drawer, things.objects],
	board: [lit, room, board, ...hung],
	bare: [lit, room, desk, ...hung],
	...(string ? { unhung: [lit, room, board] } : {}),
	proof: [room, board, desk, toolDrawer, things.drawer, things.objects, ask]
};
seen.tall = seen.desk;
seen['tall-tools'] = [...seen.tools, board, ...hung];
const keys = Object.fromEntries(Object.entries(seen).map(([name, parts]) => [name, createHash('sha256').update(JSON.stringify([LOOK[name], res, samples, denoise, parts])).digest('hex').slice(0, 16)]));
const live = argv.includes('--all') ? null : await liveVersion();
const kept = Object.keys(keys).filter((name) => live?.manifest.keys?.[name] === keys[name]);
const shoot = Object.keys(keys).filter((name) => !kept.includes(name));
for (const name of kept)
	for (const file of FILES[name].flatMap((f) => (name === 'proof' ? f : PRINTS.map((print) => named(f, print))))) await fs.copyFile(path.join(live.dir, file), path.join(outDir, file));
const photograph = (on) => {
	trouble = null;
	return run(blender, [
		'-b', '-P', path.join(ROOT, 'render/render_scene.py'), '--', // Blender resolves paths against $PWD, so give the full path
		'--scene', sceneCopy, '--out', rawDir, '--res', res, '--samples', samples, '--denoise', denoise,
		'--views', shoot.join(','), '--proof', JSON.stringify(ask), '--device', on,
		...(day ? ['--day', JSON.stringify(day)] : [])
	]);
};
try {
	await photograph(device);
} catch (e) {
	if (used === 'CPU') throw e;
	// The card failed halfway (out of memory, driver crash): the earlier photos are not to be trusted either, so reshoot the whole set on the CPU
	console.log(`DEVICE note ${used} failed (${trouble ?? 'Blender stopped'}), starting over on the CPU`);
	await fs.rm(rawDir, { recursive: true, force: true });
	await fs.mkdir(rawDir, { recursive: true });
	await photograph('cpu');
}

async function liveVersion() {
	try {
		const { version: name } = JSON.parse(await fs.readFile(path.join(RENDERS, 'current.json'), 'utf8'));
		const dir = path.join(RENDERS, name);
		return { dir, manifest: JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8')) };
	} catch {
		return null; // No version yet
	}
}
const raw = JSON.parse(await fs.readFile(path.join(rawDir, 'manifest.raw.json'), 'utf8'));
const [W, H] = raw.size;

/**
 * Every image written records where it came from (the scene file and version it was rendered from).
 * PNGs carry it in a tEXt chunk; WebP and AVIF are awkward to write to, so they get a .json file of the same name next to them (never served).
 */
async function recordOrigins(dir, origin) {
	const { crc32 } = await import('node:zlib');
	const createdAt = new Date().toISOString();
	for (const name of await fs.readdir(dir)) {
		const file = path.join(dir, name);
		if (name.endsWith('.png')) {
			const png = await fs.readFile(file);
			const text = Buffer.concat([Buffer.from('impeccable:prompt\0', 'latin1'), Buffer.from(`${name}: ${origin}`, 'latin1')]);
			const type = Buffer.from('tEXt', 'latin1');
			const len = Buffer.alloc(4);
			len.writeUInt32BE(text.length);
			const crc = Buffer.alloc(4);
			crc.writeUInt32BE(crc32(Buffer.concat([type, text])) >>> 0);
			const iend = png.length - 12;
			await fs.writeFile(file, Buffer.concat([png.subarray(0, iend), len, type, text, crc, png.subarray(iend)]));
		} else if (name.endsWith('.webp') || name.endsWith('.avif')) {
			await fs.writeFile(`${file}.json`, JSON.stringify({ prompt: `${name}: ${origin}`, createdAt }, null, 2) + '\n');
		}
	}
}

/** Average colour along each edge of the photo: used to extend the background when the photo does not fill the window. */
async function edgeColours(file) {
	const { data, info } = await sharp(file).resize(64, 40, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
	const avg = (pick) => {
		const sum = [0, 0, 0];
		let n = 0;
		for (let y = 0; y < info.height; y++)
			for (let x = 0; x < info.width; x++)
				if (pick(x, y)) {
					for (let c = 0; c < 3; c++) sum[c] += data[(y * info.width + x) * 3 + c];
					n++;
				}
		return '#' + sum.map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('');
	};
	return {
		left: avg((x) => x < 3),
		right: avg((x) => x >= info.width - 3),
		top: avg((x, y) => y < 2),
		bottom: avg((x, y) => y >= info.height - 2)
	};
}

// ---------------------------------------------------------------- photographs
/** What one print of the photos looks like. The live version has it too, for those that are reused */
const was = (print) => (day ? live?.manifest.day?.[print.slice(1)] : live && { ...live.manifest.views, tall: live.manifest.tall?.view });
const prints = {};
await Promise.all(PRINTS.map(async (print) => {
	const views = (prints[print] = {});
	for (const [name, view] of Object.entries({ ...raw.views, tall: raw.tall })) {
		if (kept.includes(name)) {
			views[name] = { ...was(print)[name], boardQuad: view.boardQuad };
			continue;
		}
		const src = path.join(rawDir, named(view.image, print));
		const [avif, webp] = [`${name}${print}.avif`, `${name}${print}.webp`];
		await sharp(src).avif({ quality: 58, effort: 6 }).toFile(path.join(outDir, avif));
		await sharp(src).webp({ quality: 84, effort: 6 }).toFile(path.join(outDir, webp));
		const lqip = await sharp(src).resize(40).webp({ quality: 60 }).toBuffer();
		views[name] = { avif, webp, lqip: `data:image/webp;base64,${lqip.toString('base64')}`, edges: await edgeColours(src), boardQuad: view.boardQuad };
	}
}));

/** A small patch laid over the desk photo, with feathered edges, except on a side that touches the edge of the picture. */
async function patch(name, feather, { image: shot, box: [x0, y0, x1, y1] } = raw[name], [W, H] = raw.size) {
	const w = x1 - x0, h = y1 - y0;
	const ramp = (d, size) => Math.min(1, d / size);
	const over = y0 <= 0; // Touches the top edge of the photo
	const alpha = Buffer.alloc(w * h);
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const t = Math.min(x0 <= 0 ? 1 : ramp(x, feather.side), x1 >= W ? 1 : ramp(w - 1 - x, feather.side), over ? 1 : ramp(y, feather.top), y1 >= H ? 1 : ramp(h - 1 - y, feather.bottom));
			alpha[y * w + x] = Math.round(255 * t * t * (3 - 2 * t));
		}
	await Promise.all(PRINTS.map(async (print) => {
		const rgb = await sharp(path.join(rawDir, named(shot, print))).removeAlpha().raw().toBuffer();
		const image = sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } });
		await image.clone().avif({ quality: 58, effort: 6 }).toFile(path.join(outDir, `${name}${print}.avif`));
		await image.clone().webp({ quality: 84, effort: 6 }).toFile(path.join(outDir, `${name}${print}.webp`));
	}));
}
// The owner's drawer pulled open; its top edge is close to the things on the desk, so the feathering is narrower
if (!kept.includes('tools')) await patch('tools', { side: 22, top: 10, bottom: 22 });
if (!kept.includes('tall-tools')) await patch('tall-tools', { side: 22, top: 8, bottom: 22 }, raw.tall.tools, raw.tall.size);
// The empty desk top: what shows behind things moved away with the tape
// The wall without the string lights
if (shoot.includes('unhung')) await patch('unhung', { side: 30, top: 30, bottom: 14 });
if (!kept.includes('bare')) await patch('bare', { side: 16, top: 16, bottom: 8 });

// ---------------------------------------------------------------- object masks
/** Which object each pixel of the index image belongs to. */
async function readIndex(file) {
	const { data, info } = await sharp(path.join(rawDir, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
	const out = new Uint8Array(info.width * info.height);
	for (let p = 0; p < out.length; p++) {
		if (data[p * 3 + 2] < 100) continue;
		out[p] = Math.round((data[p * 3] - 8) / 16) + 16 * Math.round((data[p * 3 + 1] - 8) / 16);
	}
	return { index: out, width: info.width };
}
const sceneObjects = new Map(scene.objects.map((o) => [o.id, o]));

/** The outline of every object in one photo: a mask for each, and a hit map that tells which one a point belongs to. The files of the upright photo start with tall-. */
async function outline(ids, [W, H], prefix = '') {
	const locked = await readIndex(ids.image);
	const opened = await readIndex(ids.toolsImage);
	const W2 = locked.width;
	const objects = [];
	const tools = [];
	for (const [k, entry] of ids.objects.entries()) {
		const n = k + 1;
		const { index } = entry.tool ? opened : locked;
		const alpha = new Uint8Array(W * H);
		let x0 = W, y0 = H, x1 = -1, y1 = -1, sx = 0, sy = 0, sw = 0;
		for (let y = 0; y < H; y++) {
			for (let x = 0; x < W; x++) {
				const p = 2 * y * W2 + 2 * x;
				const c = (index[p] === n) + (index[p + 1] === n) + (index[p + W2] === n) + (index[p + W2 + 1] === n);
				if (!c) continue;
				const a = Math.round((c * 255) / 4);
				alpha[y * W + x] = a;
				x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
				sx += x * a; sy += y * a; sw += a;
			}
		}
		if (x1 < 0) continue; // fully hidden behind something else: nothing to click
		const sigma = entry.blur > 1 ? entry.blur / 2.4 : 0;
		const pad = Math.ceil(sigma * 3) + 6;
		const cx0 = Math.max(0, x0 - pad), cy0 = Math.max(0, y0 - pad);
		const cx1 = Math.min(W - 1, x1 + pad), cy1 = Math.min(H - 1, y1 + pad);
		const cw = cx1 - cx0 + 1, ch = cy1 - cy0 + 1;
		const rgba = Buffer.alloc(cw * ch * 4, 255);
		for (let y = 0; y < ch; y++) {
			for (let x = 0; x < cw; x++) rgba[(y * cw + x) * 4 + 3] = alpha[(cy0 + y) * W + cx0 + x];
		}
		let img = sharp(rgba, { raw: { width: cw, height: ch, channels: 4 } });
		if (sigma >= 0.3) img = img.blur(sigma);
		const mask = `${prefix}mask-${entry.id}.png`;
		await img.png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(path.join(outDir, mask));
		const so = sceneObjects.get(entry.id);
		(entry.tool ? tools : objects).push({
			id: entry.id,
			index: n,
			kind: so?.kind ?? (entry.id.startsWith('tool-') ? 'tool' : entry.id),
			ref: so?.ref ?? null,
			color: so?.cover?.color ?? so?.paper?.color ?? null,
			bbox: [x0, y0, x1 + 1, y1 + 1],
			mask,
			maskBox: [cx0, cy0, cx1 + 1, cy1 + 1],
			centroid: [Math.round(sx / sw), Math.round(sy / sw)],
			blur: entry.blur
		});
	}

	// The hit maps: quarter size, nearest
	const HW = W / 2, HH = H / 2;
	for (const [name, { index }] of [['hit-desk.png', locked], ['hit-tools.png', opened]]) {
		const hit = Buffer.alloc(HW * HH * 3);
		for (let y = 0; y < HH; y++) {
			for (let x = 0; x < HW; x++) {
				const n = index[(4 * y + 2) * W2 + 4 * x + 2];
				if (!n) continue;
				hit[(y * HW + x) * 3] = (n % 16) * 16 + 8;
				hit[(y * HW + x) * 3 + 1] = Math.floor(n / 16) * 16 + 8;
			}
		}
		await sharp(hit, { raw: { width: HW, height: HH, channels: 3 } }).png({ compressionLevel: 9 }).toFile(path.join(outDir, prefix + name));
	}
	return { objects, tools, hit: { image: `${prefix}hit-desk.png`, scale: W / HW }, toolsHit: `${prefix}hit-tools.png` };
}
const { objects, tools, hit, toolsHit } = await outline(raw.ids, raw.size);
const upright = await outline(raw.tall.ids, raw.tall.size, 'tall-');
/** What a thing is does not depend on the photo, only where it is in it */
const places = (list) => list.map(({ kind: _, ref: __, color: ___, ...place }) => place);

// ---------------------------------------------------------------- soft desk, behind the reading pages
// The background of the reading pages: the composed frame of the desk, shrunk and then blurred into an image of a few KB. It is blurry anyway once the browser enlarges it, so no filter is needed.
if (!kept.includes('desk')) {
	const [fx0, fy0, fx1, fy1] = (raw.frame ?? [0, 0, W, H]).map(Math.round);
	for (const print of PRINTS)
		await sharp(path.join(rawDir, named(raw.views.desk.image, print)))
			.extract({ left: fx0, top: fy0, width: fx1 - fx0, height: fy1 - fy0 })
			.resize(480)
			.blur(5)
			.webp({ quality: 72 })
			.toFile(path.join(outDir, `desk-soft${print}.webp`));
}

// ---------------------------------------------------------------- light on the cork, for the notes
if (!kept.includes('board'))
	for (const print of PRINTS) await boardLightMap(path.join(rawDir, named(raw.views.board.image, print)), raw.views.board.boardQuad, raw.boardSize, path.join(outDir, `light-board${print}.png`));

// ---------------------------------------------------------------- the proof, for the owner's brush and bulb
let proof = live?.manifest.proof;
if (!kept.includes('proof')) {
	const { groups, tops, parts } = JSON.parse(await fs.readFile(path.join(rawDir, 'proof.json'), 'utf8'));
	if (groups.join() !== GROUPS.join()) throw new Error('The lights on the film do not match light.ts');
	const file = (name) => path.join(rawDir, `proof-${name}.png`);
	const to = (name) => path.join(outDir, `proof-${name}`);
	await sharp(file('light')).webp({ quality: 90, smartSubsample: true, effort: 5 }).toFile(to('light.webp'));
	await sharp(file('share')).webp({ quality: 88, smartSubsample: true }).toFile(to('share.webp'));
	await sharp(file('grain')).webp({ quality: 88, smartSubsample: true }).toFile(to('grain.webp'));
	await sharp(file('parts')).png({ compressionLevel: 9 }).toFile(to('parts.png')); // Ids must be exact
	await sharp(file('film')).removeAlpha().png({ compressionLevel: 9 }).toFile(to('film.png'));
	proof = { light: 'proof-light.webp', share: 'proof-share.webp', parts: 'proof-parts.png', grain: 'proof-grain.webp', film: 'proof-film.png', tops, surfaces: parts, paper: await paperInEachLight(file, tops, parts) };
}

/** How bright a white sheet on the board is under each light: measure the cork, then divide out the cork's own colour. */
async function paperInEachLight(file, tops, parts) {
	const half = async (name, kernel) => (await sharp(file(name)).resize(W / 2, H / 2, { kernel }).removeAlpha().raw().toBuffer());
	const [which, grain] = [await half('parts', 'nearest'), await half('grain', 'cubic')];
	const beams = await sharp(file('light')).removeAlpha().raw().toBuffer();
	const cork = parts.indexOf('board.surface') + 1;
	const { color, material } = readLooks(scene)['board.surface'];
	const base = lin(color), channel = kindsOf('board.surface').indexOf(material), w = W / 2, h = H / 2;
	const sums = tops.map(() => [0, 0, 0]);
	let shade = 0, n = 0;
	const cols = across(tops.length);
	for (let y = 0; y < h; y += 2)
		for (let x = 0; x < w; x += 2) {
			const p = (y * w + x) * 3;
			if (which[p] !== cork || which[p + 2] < 250) continue;
			n++;
			shade += grain[p + channel] / 200;
			for (const [g, sum] of sums.entries()) {
				const q = (((g / cols) | 0) * h + y) * w * cols * 3 + ((g % cols) * w + x) * 3;
				for (let c = 0; c < 3; c++) sum[c] += (beams[q + c] / 255) ** LIGHT_GAMMA * tops[g];
			}
		}
	return sums.map((sum) => sum.map((v, c) => (0.8 * v) / Math.max(1e-6, shade * base[c])));
}
const film = await sharp(path.join(outDir, proof.film)).removeAlpha().raw().toBuffer();
const under = (l, string) => ({ gains: gains(l, string), exposure: l.exposure });
const noteTint = (light) => paperTint((v) => expose(film, 3, v), proof.paper, under(light, string), under(FIRST));

// ---------------------------------------------------------------- manifest + atomic switch
const pair = (name, print) => ({ avif: `${name}${print}.avif`, webp: `${name}${print}.webp` });
// Where nothing is said about the time, it is morning
const main = day ? '-morning' : '';
const manifest = {
	version,
	createdAt: new Date().toISOString(),
	size: [W, H],
	frame: raw.frame ?? [0, 0, W, H],
	light: `light-board${main}.png`,
	noteTint: noteTint(day?.morning ?? light),
	cork: board.surface.color,
	proof,
	backdrop: `desk-soft${main}.webp`,
	views: { desk: prints[main].desk, board: prints[main].board },
	hit,
	objects,
	tools: { ...pair('tools', main), box: raw.tools.box, hit: toolsHit, objects: tools, bare: { ...pair('bare', main), box: raw.bare.box }, ...(string ? { unhung: { ...pair('unhung', main), box: raw.unhung.box } } : {}) },
	camera: raw.camera,
	boardSize: raw.boardSize,
	// The photo for phones held upright. frame: what has to stay in view
	tall: {
		size: raw.tall.size,
		frame: raw.tall.frame,
		view: prints[main].tall,
		hit: upright.hit,
		objects: places(upright.objects),
		tools: { ...pair('tall-tools', main), box: raw.tall.tools.box, hit: upright.toolsHit, objects: places(upright.tools) }
	},
	time: light.preset,
	// If the light follows the clock: everything above that looks different at each time of day
	...(day
		? {
				clock: light.clock,
				day: Object.fromEntries(
					TIMES.map((time) => {
						const print = `-${time}`;
						const patches = { tools: pair('tools', print), bare: pair('bare', print), ...(string ? { unhung: pair('unhung', print) } : {}), tallTools: pair('tall-tools', print) };
						return [time, { ...prints[print], ...patches, light: `light-board${print}.png`, noteTint: noteTint(day[time]), backdrop: `desk-soft${print}.webp` }];
					})
				)
			}
		: {}),
	keys,
	device: used,
	// How long a full reshoot of the desk takes, for the estimate shown to the owner; if the desk photo was reused this time, keep the previous figure, plus the upright photo if that one did not have it
	seconds: kept.includes('desk') ? live.manifest.seconds + (live.manifest.tall ? 0 : Math.round((Date.now() - t0) / 1000)) : Math.round((Date.now() - t0) / 1000)
};
await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest));
await recordOrigins(outDir, `Blender ${samples}-sample render of ${path.relative(ROOT, sceneFile)} by scripts/render.mjs, version ${version}`);
if (!argv.includes('--keep-raw')) await fs.rm(rawDir, { recursive: true, force: true });

const pointer = path.join(RENDERS, 'current.json');
await fs.writeFile(`${pointer}.tmp`, JSON.stringify({ version }));
await fs.rename(`${pointer}.tmp`, pointer);

// Keep only the latest versions. Unfinished ones (no manifest) do not count, and are cleared only after a day, so that one still being shot is not deleted
const versions = [];
for (const d of (await fs.readdir(RENDERS, { withFileTypes: true })).filter((d) => d.isDirectory())) {
	const dir = path.join(RENDERS, d.name);
	if (existsSync(path.join(dir, 'manifest.json'))) versions.push(d.name);
	else if (Date.now() - (await fs.stat(dir)).mtimeMs > 86_400_000) await fs.rm(dir, { recursive: true, force: true });
}
for (const old of versions.sort().slice(0, -KEEP_VERSIONS)) await fs.rm(path.join(RENDERS, old), { recursive: true, force: true });
console.log(`PUBLISHED ${version} in ${Math.round((Date.now() - t0) / 1000)}s (${objects.length} clickable objects)`);

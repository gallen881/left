<script lang="ts">
	// The home page: one pre-rendered photo of a miniature desk, plus the exact outline of every object.
	// The mouse uses the hit map to tell what it points at; the keyboard walks through the objects with invisible buttons on the photo.
	import { onMount, setContext, tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import BoardNotes from './BoardNotes.svelte';
	import { Arrangement } from './arrangement.svelte';
	import { loaded } from './loaded';
	import NoteCloseup from './NoteCloseup.svelte';
	import NotePad from './NotePad.svelte';
	import NoteWriter from './NoteWriter.svelte';
	import { TIME_NAMES } from './names';
	import { blankNote } from './notes';
	import OwnerSlip from './OwnerSlip.svelte';
	import Preview from './Preview.svelte';
	import { COVERED, Covered, FROM_BELOW } from './Sheet.svelte';
	import type { Studio } from './studio.svelte';
	import { Sweep } from './sweep.svelte';
	import Tape from './Tape.svelte';
	import Sketch from '../Sketch.svelte';
	import { fit, fitTransform, frameIn, lerpQuad, mapPoint, onScreen, planeToQuad, shifted, slide, SMALLEST, warp, type Framing } from './geometry';
	import type { Desk, DeskObject, PhotoStatus, ToolName } from './types';
	import { standing, UPRIGHT } from './upright';
	import { local } from '../local';
	import { UNNAMED, type SiteChange } from '../site';

	let { desk: data, initialView = 'desk' }: { desk: Desk; initialView?: 'desk' | 'board' } = $props();

	let look = $state(false); // The browser has taken over and knows the size of the screen
	let plan = $state.raw<Arrangement | null>(null); // Set while the tape is in hand
	let studio = $state.raw<Studio | null>(null); // Set while the brush or the light bulb is in hand
	const busy = $derived(!!plan || !!studio);

	// A phone held upright shows its own photo, taken from higher up. For moving, painting and lighting things there is only the one everybody else sees
	const upright = new MediaQuery(UPRIGHT);
	const stands = $derived(look && upright.current && !!data.tall && !busy);
	const desk = $derived(stands ? standing(data) : data);

	const UNIT = 10; // px per cm on the board plane
	const W = $derived(desk.size[0]);
	const H = $derived(desk.size[1]);
	const [boardW, boardH] = $derived(data.size);

	let vw = $state(0);
	let vh = $state(0);
	// svelte-ignore state_referenced_locally
	let view = $state<'desk' | 'board'>(initialView); // only the starting view: later changes come from the URL
	let moving = $state(false);
	let hovered = $state<string | null>(null);
	let focused = $state<string | null>(null);
	let opened = $state<DeskObject | null>(null);
	// The photo is visible right away in the page the server sends; only if it is still loading when the browser takes over does it develop after loading
	let deskLoaded = $state(true);
	let boardLoaded = $state(true);
	let deskPhoto = $state<HTMLImageElement>();
	let boardPhoto = $state<HTMLImageElement>();
	let pulledPhoto = $state<HTMLImageElement>();
	let intro = $state(false);
	let pushedBoard = false;

	let deskStage = $state<HTMLElement>();
	let boardStage = $state<HTMLElement>();
	let buttons = $state<Record<string, HTMLButtonElement>>({});

	// What must stay in view: in the whole view, everything on the desk (with the board and the drawers) plus a small margin; in the close-up, the cork plus a border.
	const keepDesk = $derived.by<[number, number, number, number]>(() => {
		if (stands) return desk.frame;
		const b = desk.objects.map((o) => o.bbox);
		const pad = 0.025 * (desk.frame[2] - desk.frame[0]);
		return [
			Math.min(...b.map((r) => r[0])) - pad,
			Math.min(...b.map((r) => r[1])) - pad,
			Math.max(...b.map((r) => r[2])) + pad,
			Math.max(...b.map((r) => r[3])) + pad
		];
	});
	const keepBoard = $derived.by<[number, number, number, number]>(() => {
		const q = desk.board.boardQuad;
		const pad = 0.05 * (q[1][0] - q[0][0]);
		return [Math.min(q[0][0], q[3][0]) - pad, Math.min(q[0][1], q[1][1]) - pad, Math.max(q[1][0], q[2][0]) + pad, Math.max(q[2][1], q[3][1]) + pad];
	});
	const view0 = $derived<[number, number]>([vw || desk.frame[2] - desk.frame[0], vh || desk.frame[3] - desk.frame[1]]);
	const wholeFit = $derived(fit(view0[0], view0[1], W, H, desk.frame, keepDesk));
	/** The whole desk is in view, but the things on it are too small to tell apart with a finger */
	const small = $derived(wholeFit.scale < SMALLEST);
	/** Come close to this thing, and to what is around it */
	let close = $state<string | null>(page.state.close ?? null);
	let stepping = $state(false); // The camera is on its way there or back
	let crowdBefore: number[] | null = null; // What the camera is close to may go away, such as the tools when the drawer is locked
	const crowd = $derived.by<number[] | null>(() => {
		if (!small || busy || !close) return null;
		const o = all.find((o) => o.id === close);
		if (!o) return crowdBefore;
		const near = 6 / wholeFit.scale;
		const drawer = (k: string) => k === 'tool' || k === 'envelope'; // What is in the drawer belongs together
		const boxes = all
			.filter((p) => p.kind !== 'board' && (p === o || (drawer(o.kind) && drawer(p.kind)) || (p.bbox[0] < o.bbox[2] + near && p.bbox[2] > o.bbox[0] - near && p.bbox[1] < o.bbox[3] + near && p.bbox[3] > o.bbox[1] - near)))
			.map((p) => p.bbox);
		return (crowdBefore = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))]);
	});
	const deskFit = $derived.by<Framing>(() => {
		if (busy) return frameIn(view0[0], view0[1], W, H, desk.frame, keepDesk);
		if (!crowd) return { ...wholeFit, track: view0, sweeps: false };
		const fills = Math.min((view0[0] * 0.86) / (crowd[2] - crowd[0]), (view0[1] * 0.6) / (crowd[3] - crowd[1]));
		return slide(view0[0], view0[1], W, H, keepDesk, Math.min(1.1, Math.max(wholeFit.scale * 1.8, fills)));
	});
	// The note pad hangs at the bottom right: slid all the way over, there is bare wall below it and not a note
	const boardFit = $derived(frameIn(view0[0], view0[1], boardW, boardH, data.frame, keepBoard, 90));

	// On a phone the photo is larger than the screen and slides: these say which part is in view
	const deskSweep = new Sweep();
	const boardSweep = new Sweep();
	/** A sheet that comes up from the bottom covers part of the photo: what it is about moves up, out from under it */
	const covered = new Covered();
	setContext(COVERED, covered);
	const fromBelow = new MediaQuery(FROM_BELOW);
	const deskSeen = $derived(deskSweep.seen(deskFit));
	const boardSeen = $derived(boardSweep.seen(boardFit));
	/** The part of the photo the sheet is about */
	const subject = $derived.by<number[] | null>(() => {
		if (!fromBelow.current) return null;
		if (view === 'board') {
			const n = notes.find((n) => n.id === near);
			if (!n) return null;
			const at = (x: number, y: number) => mapPoint(boardPlane, desk.board.boardQuad, [x, y]);
			return [...at(n.x, n.y), ...at(n.x + 14, n.y + 15)];
		}
		if (opened) return all.find((o) => o.id === opened?.id)?.bbox ?? null;
		if (studio?.tool === 'light') return desk.tools?.bare.box ?? null;
		if (studio && picked) return [...desk.objects, ...decor].find((o) => o.id === picked)?.bbox ?? desk.tools?.bare.box ?? null;
		return null;
	});
	const lift = $derived.by(() => {
		if (!subject || !covered.height) return 0;
		const [f, sweep] = view === 'board' ? [boardFit, boardSweep] : [deskFit, deskSweep];
		const y = f.y - untrack(() => sweep.y); // Where it is when the sheet comes; sliding the photo after that must not move it back
		const top = y + subject[1] * f.scale, bottom = y + subject[3] * f.scale;
		const room = vh - covered.height;
		// Up until there is a little air below it, but its top stays on screen, and never further than the sheet reaches
		return Math.round(Math.max(0, Math.min(bottom + 26 - room, top - 24, covered.height)));
	});
	// The same thing also slides in from the side, if it is not in view
	$effect(() => {
		if (!subject || !covered.height) return;
		untrack(() => {
			const [sweep, f, seen] = view === 'board' ? [boardSweep, boardFit, boardSeen] : [deskSweep, deskFit, deskSeen];
			if (!f.sweeps) return;
			const x0 = seen.x + subject[0] * f.scale, x1 = seen.x + subject[2] * f.scale;
			if (x0 < 12 || x1 > vw - 12) sweep.glide((x0 + x1) / 2 - vw / 2, 0, reduceMotion());
		});
	});
	// When the photo does not fill the window, its edges are feathered into an enlarged, blurred copy of itself behind
	const feather = (f: { scale: number }, w: number, h: number) => ({
		'feather-x': w * f.scale < view0[0] - 1,
		'feather-y': h * f.scale < view0[1] - 1
	});

	// Keyboard order: books first (the main action), then albums, sticky notes and drawers, and the board last
	const ORDER = ['book', 'album', 'sticky', 'drawer', 'tools', 'tool', 'envelope', 'board'];
	const all = $derived([...desk.objects, ...(desk.tools?.objects ?? [])]);
	const ordered = $derived(
		[...all].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.centroid[1] - b.centroid[1])
	);
	const decor = $derived(desk.tools?.decor ?? []);
	const byIndex = $derived(new Map([...all, ...decor].map((o) => [o.index, o])));
	const boardObject = $derived(desk.objects.find((o) => o.kind === 'board'));
	const active = $derived(all.find((o) => o.id === (focused ?? hovered)) ?? null);
	const photoSet = (v: 'desk' | 'board') =>
		`image-set(url("${desk.base}${desk[v].avif}") type("image/avif"), url("${desk.base}${desk[v].webp}") type("image/webp"))`;

	// ------------------------------------------------------------ hit-testing
	let hit: { data: Uint8ClampedArray; w: number; h: number } | null = null;

	onMount(() => {
		look = true;
		if (deskPhoto && !deskPhoto.complete) deskLoaded = false;
		if (deskLoaded) deskShown();
		if (boardPhoto && !boardPhoto.complete) boardLoaded = false;
		lastName = local.get('note-name') ?? '';
	});

	/** Which part of a photo that is larger than the screen to begin with */
	function settle() {
		if (crowd) deskSweep.to(deskFit.x + ((crowd[0] + crowd[2]) / 2) * deskFit.scale - vw / 2, deskFit.y + ((crowd[1] + crowd[3]) / 2) * deskFit.scale - vh / 2);
		else if (deskFit.track[1] > vh + 1) {
			// Held sideways, the board is at the top and the desk below it, so start at the desk
			const highest = Math.min(...desk.objects.filter((o) => o.kind !== 'board').map((o) => o.bbox[1]));
			deskSweep.to(0, deskFit.y + highest * deskFit.scale - 14);
		} else deskSweep.to(0, 0);
	}
	const framing = $derived(`${stands} ${busy} ${crowd ? close : ''} ${vw} ${vh}`);
	$effect(() => {
		void framing;
		tick().then(settle); // Once the photo has its new size
	});

	// Turning the phone, or picking up a tool, changes to the other photo: it develops too
	const photoShown = $derived(desk.desk.webp);
	let photoBefore: string | null = null;
	$effect(() => {
		if (!look) return;
		if (photoBefore && photoBefore !== photoShown && !untrack(() => ending)) {
			deskLoaded = false; // Until it has loaded
		}
		photoBefore = photoShown;
	});
	// ------------------------------------------------------------ the light follows the clock
	/** The photos of the time of day that is ending: they lie on top of the new ones and fade away. Only while the light changes */
	let ending = $state.raw<{ desk?: string; board?: string; pulled?: string; edges: Record<'desk' | 'board', Desk['desk']['edges']>; fades: boolean } | null>(null);
	/** How long the light takes to change */
	const TURN = 5000;
	/** When the next time of day begins */
	const due = $derived.by(() => (data.left === null ? null : Date.now() + data.left));
	let notBefore = 0; // After a failure, wait a little
	$effect(() => {
		if (due === null || busy || moving || ending) return; // With a tool in hand the photo stays as it is
		let timer: ReturnType<typeof setTimeout>;
		const look = () => {
			clearTimeout(timer);
			const wait = Math.max(due, notBefore) - Date.now();
			if (wait > 0) timer = setTimeout(look, wait + 200);
			else if (document.visibilityState === 'visible')
				turn().catch(() => {
					notBefore = Date.now() + 60_000;
					look();
				});
		};
		look();
		document.addEventListener('visibilitychange', look); // A computer that was asleep did not count the time
		return () => {
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', look);
		};
	});

	async function turn() {
		// Without a connection, asking for new data would replace the desk with an error page
		if (!(await fetch('/', { method: 'HEAD' })).ok) throw new Error('The site does not answer');
		ending = { desk: deskPhoto?.currentSrc, board: boardPhoto?.complete ? boardPhoto.currentSrc : undefined, pulled: pulledPhoto?.currentSrc, edges: { desk: desk.desk.edges, board: desk.board.edges }, fades: false };
		try {
			await refreshAll();
			await tick();
			await (view === 'board' ? boardPhoto : deskPhoto)?.decode().catch(() => {});
			ending = { ...ending, fades: true };
			await new Promise((done) => setTimeout(done, reduceMotion() ? 0 : TURN));
		} finally {
			ending = null;
		}
	}

	// With the drawer open, a tool may be picked up at any moment, and that needs the other photo
	$effect(() => {
		if (stands && data.tools && deskPhoto?.currentSrc.endsWith('.avif')) for (const file of [data.desk.avif, data.tools.avif]) new Image().src = data.base + file;
	});

	// The hit map changes too when the drawer opens or a new photo arrives
	$effect(() => {
		const img = new Image();
		let current = true;
		img.src = desk.base + (desk.tools?.hit ?? desk.hit.image);
		img.decode().then(() => {
			if (!current) return;
			const c = document.createElement('canvas');
			c.width = img.naturalWidth;
			c.height = img.naturalHeight;
			const ctx = c.getContext('2d', { willReadFrequently: true });
			if (!ctx) return;
			ctx.drawImage(img, 0, 0);
			hit = { data: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
		});
		return () => (current = false);
	});

	function indexAt(hx: number, hy: number): number {
		if (!hit || hx < 0 || hy < 0 || hx >= hit.w || hy >= hit.h) return 0;
		const p = (hy * hit.w + hx) * 4;
		const r = hit.data[p];
		const g = hit.data[p + 1];
		if (r < 4 && g < 4) return 0;
		return Math.round((r - 8) / 16) + 16 * Math.round((g - 8) / 16);
	}

	const toPhoto = (clientX: number, clientY: number): [number, number] => [(clientX - deskSeen.x) / deskSeen.scale, (clientY + lift - deskSeen.y) / deskSeen.scale];

	/** Which object is at this point of the photo; small things (sticky notes) get a few pixels of tolerance, and more under a finger. */
	function objectAt(x: number, y: number, tolerance = 3): DeskObject | null {
		const hx = Math.floor(x / desk.hit.scale);
		const hy = Math.floor(y / desk.hit.scale);
		let n = indexAt(hx, hy);
		for (let r = 1; !n && r <= tolerance; r++) {
			for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
				n = indexAt(hx + dx, hy + dy);
				if (n) break;
			}
		}
		return byIndex.get(n) ?? null;
	}

	/** The last thing used was a finger, not a mouse or the keyboard */
	let touching = false;
	/** Where it came down. The browser moves a tap onto the nearest button, which among thin book spines is often the wrong one */
	let finger = { clientX: 0, clientY: 0 };
	type Spot = typeof finger;
	/** A finger is about 20 px across; the hit map is smaller than the photo */
	const touched = (e: Spot) => objectAt(...toPhoto(e.clientX, e.clientY), touching ? Math.round(11 / deskFit.scale / desk.hit.scale) : 3);

	/** What a finger pressed on. With the whole desk on a small screen there may be several things under it: then which of them is not clear. */
	function pressed(e: Spot): { o: DeskObject | null; unclear?: boolean } {
		const o = touched(e);
		if (!touching || !small || crowd || o?.kind === 'board') return { o };
		const [x, y] = toPhoto(e.clientX, e.clientY).map((v) => v / desk.hit.scale);
		const r = 15 / deskFit.scale / desk.hit.scale;
		const counts = new Map<number, number>();
		let sum = 0;
		for (let dy = -r; dy <= r; dy += 2)
			for (let dx = -r; dx <= r; dx += 2) {
				if (dx * dx + dy * dy > r * r) continue;
				const n = indexAt(Math.floor(x + dx), Math.floor(y + dy));
				const kind = byIndex.get(n)?.content.type;
				if (!kind || kind === 'board' || kind === 'decor') continue;
				counts.set(n, (counts.get(n) ?? 0) + 1);
				sum++;
			}
		if (counts.size < 2) return { o };
		const [n, most] = [...counts].sort((a, b) => b[1] - a[1])[0];
		const main = byIndex.get(n)!;
		return o === main && most > sum * 0.8 ? { o } : { o: main, unclear: true };
	}

	// A finger cannot hover: resting on something lights it up and shows its name, and letting go opens it. A finger that slides away only looked around.
	let resting: ReturnType<typeof setTimeout> | undefined;
	function onpointerdown(e: PointerEvent) {
		if (!touching || view !== 'desk' || moving || stepping || busy) return;
		const { o, unclear } = pressed(e);
		clearTimeout(resting);
		if (o && !unclear && o.content.type !== 'decor') resting = setTimeout(() => (hovered = o.id), 90);
	}
	function letGo() {
		clearTimeout(resting);
		if (touching) hovered = null;
	}

	function onpointermove(e: PointerEvent) {
		if (view !== 'desk' || moving || stepping || busy || e.pointerType === 'touch') return;
		const o = objectAt(...toPhoto(e.clientX, e.clientY));
		hovered = o && o.content.type !== 'decor' ? o.id : null; // Decorations are only for looks and do not react to the pointer
		// After closing something the focus is back on it. Once the mouse really moves, what it points at counts, not what was open.
		// (The browser also reports moves of its own when the page changes under a resting mouse; those have no distance)
		if (e.movementX || e.movementY) focused = null;
	}

	function onclick(e: MouseEvent) {
		if (view !== 'desk' || moving || stepping || busy) return;
		const at = touching ? finger : e;
		const { o, unclear } = pressed(at);
		if (o?.kind === 'board') aimed = mapPoint(desk.desk.boardQuad, desk.board.boardQuad, toPhoto(at.clientX, at.clientY));
		if (o && unclear) comeClose(o.id);
		else if (o && o.content.type !== 'decor') open(o);
		else if (opened || !crowd) opened = null;
		else stepBack();
	}
	/** The place on the board that was pressed: on a phone, that is the part to come close to */
	let aimed: [number, number] | null = null;

	// ------------------------------------------------------------ open / preview
	function open(o: DeskObject) {
		if (o.kind === 'board') {
			opened = null;
			enterBoard();
			return;
		}
		if (o.content.type === 'tool' && o.content.tool !== 'stamp') {
			opened = null;
			use(o.content.tool);
			return;
		}
		opened = opened?.id === o.id ? null : o;
	}

	function closePreview() {
		const id = opened?.id;
		opened = null;
		if (id) buttons[id]?.focus({ preventScroll: true });
	}

	// Whatever somebody wrote (sticky notes, open books, the notes on the board) is in handwriting, a font of many small files.
	// The photo comes first: only once it shows are the files fetched that the notes on the board need (until then, the usual font shows)
	const handwriting = () => import('../assets/article-hand/article-hand.css');
	$effect(() => {
		if (look && (view === 'board' ? boardLoaded : deskLoaded)) handwriting().catch(() => {});
	});
	// Pointing at a sticky note, or taking a first look at a book, fetches what its words need, so they are usually there when it opens
	$effect(() => {
		const note = (opened ?? active)?.content, book = opened?.content;
		const words =
			note?.type === 'essay' ? note.html.replace(/<[^>]*>/g, '')
			: book?.type === 'book' ? [book.title, '目錄篇', ...book.articles.flatMap((a) => [a.title, a.date])].join('')
			: '';
		if (!words) return;
		handwriting().then(() => document.fonts.load('1em "Article Hand"', words)).catch(() => {});
	});

	// ------------------------------------------------------------ the owner's drawer
	/** The decoration box is open: things can be moved as with the tape, and there is also the box */
	let boxOpen = $state(false);
	/** The code for the paint and light tools: fetched as soon as the drawer opens, so there is no wait when they are picked up */
	let kit = $state.raw<typeof import('./retouching') | null>(null);
	const unpack = async () => (kit ??= await import('./retouching'));
	$effect(() => {
		if (desk.tools) unpack().catch(() => {}); // If the download failed, picking up the tool tries again
	});
	/** Which surface the brush is changing, and on which side the tracing paper goes */
	let picked = $state<string | null>(null);
	let pickedSide = $state<'left' | 'right'>('right');
	let lastPicked = $state('desk.top');
	/** The colour the notes take on while the light changes */
	let paper = $state<string | null>(null);
	let hint = $state<{ text: string; x: number; y: number } | null>(null);
	let sliding = $state(false); // Just unlocked; the drawer is sliding open
	let trouble = $state('');
	let saving = $state(false);
	/** With the tape in hand, which part of the photo beckons: the drawer can take things, notes can be moved on the board */
	let beckon = $state<{ drawer?: 'ready' | 'over'; board?: 'over'; unhung?: boolean }>({});
	/** The progress of the photo as last asked, newer than the page data */
	let polled = $state.raw<PhotoStatus | null>(null);
	let arrived = $state(false); // A new photo was just put in place

	async function call(method: string, path: string, body?: unknown): Promise<Response | null> {
		trouble = '';
		try {
			const res = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
			if (res.ok) return res;
			trouble = (await res.json().catch(() => null))?.message ?? '沒有成功，請再試一次。';
			if (res.status === 403) {
				// The login expired: the drawer has locked itself, so put the tape down too instead of getting stuck arranging things
				await refreshAll();
				plan = studio = opened = hint = picked = null;
				boxOpen = false;
				beckon = {};
			}
		} catch {
			trouble = '連不上伺服器，請再試一次。';
		}
		return null;
	}

	async function onunlock() {
		sliding = true;
		await refreshAll();
		opened = null;
		trouble = '';
		await tick();
		const first = desk.tools?.objects[0];
		if (first) buttons[first.id]?.focus({ preventScroll: true });
		if (first && small && !close) comeClose(first.id); // The tools in it are small: come closer as it opens
	}

	async function use(tool: ToolName) {
		hovered = null;
		if (tool === 'write') goto('/write');
		else if (tool === 'tape' && desk.tools) plan = new Arrangement(desk.tools);
		else if (tool === 'decor' && desk.tools) {
			trouble = '';
			if (!(await unpack().catch(() => null))) return void (trouble = '連不上伺服器，請再試一次。');
			if (busy || !desk.tools) return;
			plan = new Arrangement(desk.tools);
			boxOpen = true;
		}
		else if ((tool === 'paint' || tool === 'light') && desk.tools?.studio) {
			trouble = '';
			const ready = await unpack().catch(() => null);
			if (!ready) return void (trouble = '連不上伺服器，請再試一次。');
			if (busy || !desk.tools?.studio) return; // Meanwhile another tool was picked up, or the drawer was locked
			studio = new ready.Studio(tool, desk.tools.studio.now, desk.left === null ? null : desk.time);
			// Picking up the brush opens the samples for the desk first: seeing them shows what can be changed
			if (tool === 'paint') pick('desk.top', 0);
		}
		else if (tool === 'usb') {
			trouble = '';
			if (desk.tools?.things.some((t) => t.kind === 'book')) location.assign('/tools/articles'); // Answered with a file, so the page stays
			else trouble = '還沒有文章。';
		}
		else if (tool === 'lock' && (await call('POST', '/tools/lock'))) {
			focused = null;
			sliding = false;
			await refreshAll();
			await tick();
			if (crowd) stepBack(); // There is nothing left to be close to
			buttons.tools?.focus({ preventScroll: true });
		}
	}

	async function putDown() {
		const tool = studio?.tool ?? (boxOpen ? 'decor' : 'tape');
		plan = studio = opened = hint = picked = paper = null;
		boxOpen = false;
		beckon = {};
		await tick();
		buttons[`tool-${tool}`]?.focus({ preventScroll: true });
	}

	function pick(id: string, x: number) {
		if (picked === id) return stopPicking();
		// The tracing paper must not cover what is being changed
		const box = [...desk.objects, ...decor].find((o) => o.id === id)?.bbox;
		pickedSide = (box ? (box[0] + box[2]) / 2 : x) > W * 0.55 ? 'left' : 'right';
		picked = lastPicked = id;
	}

	function stopPicking() {
		const id = picked;
		picked = null;
		focusOn(`[data-surface="${id}"]`);
	}

	/** The titles of books, albums and sticky notes */
	const nameOf = (id: string) => kit?.PLACES[id]?.name ?? kit?.DECOR[id]?.name ?? desk.objects.find((o) => o.id === id)?.label ?? '';

	async function saveStudio() {
		if (!studio || saving) return;
		if (studio.changed) {
			saving = true;
			const saved = await call('PUT', '/tools/look', studio.body);
			if (saved) await refreshAll();
			saving = false;
			if (!saved) return;
		}
		await putDown();
	}

	async function saveArrangement() {
		if (!plan || saving) return;
		if (plan.changed) {
			saving = true;
			const objects = plan.items.map(({ id, pos, on }) => ({ id, pos, on }));
			const saved = await call('PUT', '/tools/arrange', { objects });
			if (saved) await refreshAll();
			saving = false;
			if (!saved) return; // The desk is still as it was arranged, so the button can be pressed again
		}
		await putDown();
	}

	async function stamp(change: SiteChange) {
		if (!(await call('PUT', '/tools/site', change))) return false;
		await refreshAll();
		await tick();
		nameTab();
		return true;
	}

	async function retake() {
		if (await call('POST', '/tools/photo')) await refreshAll();
	}

	// While a new photo is being taken, ask now and then whether it is done, and swap it in when it is
	$effect(() => {
		if (desk.tools?.photo.state !== 'shooting') return;
		const { version } = desk.tools.photo;
		const timer = setInterval(async () => {
			const res = await fetch('/tools/photo').catch(() => null);
			if (!res) return;
			const now: PhotoStatus | null = res.ok ? await res.json() : null;
			if (now?.state === 'shooting' && now.version === version) polled = now;
			else if (!busy) {
				await refreshAll();
				if (now?.state === 'fresh') {
					arrived = true;
					setTimeout(() => (arrived = false), 7000);
				}
			}
		}, 15_000);
		return () => {
			clearInterval(timer);
			polled = null;
		};
	});

	// ------------------------------------------------------------ notes on the board
	/** Notes that were moved use these positions until the server's data returns; n is the order of moving, later ones on top */
	let movedNotes = $state<Record<number, { x: number; y: number; n: number }>>({});
	let moves = 0;
	const savedSpots: Record<number, { x: number; y: number; n: number }> = {};
	const saveTimers: Record<number, ReturnType<typeof setTimeout>> = {};
	const notes = $derived(desk.notes.map((n) => ({ ...n, ...movedNotes[n.id] })));
	/** A half-written note: still there after putting it away and opening it again */
	let draft = $state(blankNote());
	let lastName = ''; // What this browser signed its last note with
	let signed = ''; // The name that was put under the note for them
	let writing = $state(false);
	let near = $state<number | null>(null); // Which note is being looked at up close
	let landed = $state<number | null>(null); // Just put up
	let sent = $state(false); // A photo was just handed to the owner
	const nearNote = $derived(notes.find((n) => n.id === near) ?? null);
	let freshAt = Date.now();

	/** Ask the server for the latest board */
	async function freshen() {
		await refreshAll();
		freshAt = Date.now();
		movedNotes = {};
	}

	function moveNote(id: number, x: number, y: number, settled: boolean) {
		movedNotes[id] = { x, y, n: ++moves };
		clearTimeout(saveTimers[id]);
		saveTimers[id] = setTimeout(() => saveSpot(id), settled ? 0 : 500);
	}

	async function saveSpot(id: number) {
		const spot = movedNotes[id];
		if (!spot) return;
		if (await call('PATCH', `/notes/${id}`, { x: spot.x, y: spot.y })) savedSpots[id] = spot;
		else if (savedSpots[id]) movedNotes[id] = savedSpots[id];
		else delete movedNotes[id];
	}

	const focusOn = async (selector: string) => {
		await tick();
		document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
	};

	/** The owner's notes are signed with the name on the stamp's card, other notes with the last name used. A name written by hand for this note stays. */
	function sign() {
		if (draft.name.trim() && draft.name !== signed) return;
		const { owner } = page.data.site;
		draft.name = signed = desk.tools && owner !== UNNAMED.owner ? owner : lastName;
	}

	function write() {
		near = null;
		sign();
		writing = true;
	}

	function stopWriting() {
		writing = false;
		focusOn('#note-pad');
	}

	async function onposted({ id, waiting }: { id: number; waiting: boolean }) {
		if (draft.name !== signed) local.set('note-name', (lastName = draft.name));
		if (draft.photo) URL.revokeObjectURL(draft.photo.url);
		draft = { ...blankNote(), color: draft.color };
		writing = false;
		trouble = '';
		if (waiting) {
			sent = true;
			setTimeout(() => (sent = false), 5000);
			return;
		}
		await freshen();
		landed = id;
		setTimeout(() => (landed = null), 1200);
		focusOn(`[data-note="${id}"]`);
	}

	function putNear() {
		const id = near;
		near = null;
		focusOn(`[data-note="${id}"]`);
	}

	const removeNote = async (id: number) => !!(await call('DELETE', `/tools/notes/${id}`));

	async function putUp(id: number) {
		await call('POST', `/tools/notes/${id}`);
		await freshen();
	}

	async function putNotesBack() {
		if (await call('POST', '/tools/notes/back')) await freshen();
	}

	const boardPlane = $derived<[[number, number], [number, number], [number, number], [number, number]]>([[0, 0], [desk.boardSize[0], 0], [desk.boardSize[0], desk.boardSize[1]], [0, desk.boardSize[1]]]);
	const toBoard = (clientX: number, clientY: number) => mapPoint(onScreen(desk.board.boardQuad, boardSeen), boardPlane, [clientX, clientY + lift]);

	const previewSide = $derived(opened && opened.centroid[0] > W * 0.55 ? 'left' : 'right');

	// ------------------------------------------------------------ desk <-> board
	const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	let pushedClose = false;
	function comeClose(id: string) {
		pushedClose = true;
		goto('/', { state: { view: 'desk', close: id }, shallow: true });
	}
	function stepBack() {
		if (pushedClose) {
			pushedClose = false;
			history.back();
		} else goto('/', { state: { view: 'desk' }, shallow: true });
	}

	$effect(() => {
		const target = page.state.close ?? null;
		if (view === 'desk' && page.state.view !== 'board' && !moving && !stepping && target !== close) untrack(() => step(target));
	});

	/** The camera comes close to something on the desk, or steps back: from where the photo was to where it is now */
	async function step(target: string | null) {
		const from = deskSeen;
		hovered = opened = null;
		close = target;
		await tick();
		settle();
		if (!deskStage || !vw || reduceMotion()) return;
		stepping = true;
		const start = { scale: from.scale, x: from.x + deskSweep.x, y: from.y + deskSweep.y };
		await deskStage.animate([{ transform: fitTransform(start) }, { transform: fitTransform(deskFit) }], { duration: 560, easing: 'cubic-bezier(0.45, 0, 0.15, 1)' }).finished.catch(() => {});
		stepping = false;
	}

	/** A mouse wheel only turns up and down; in a narrow window it slides the photo sideways */
	function sideways(e: WheelEvent, sweep: Sweep) {
		const { el } = sweep;
		if (!el || e.ctrlKey || el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
		el.scrollLeft += e.deltaY;
	}

	function enterBoard() {
		pushedBoard = true;
		goto('/board', { state: { view: 'board' }, shallow: true });
	}

	function leaveBoard() {
		if (pushedBoard) {
			pushedBoard = false;
			history.back();
		} else {
			goto('/', { state: { view: 'desk' }, shallow: true });
		}
	}

	$effect(() => {
		const target = page.state.view ?? (location.pathname.startsWith('/board') ? 'board' : 'desk');
		if (target !== view) go(target);
	});

	/** Between the desk and the board no new page is loaded, so the browser's tab has to be told */
	function nameTab() {
		const { title } = page.data.site;
		document.title = view === 'board' ? `布告欄・${title}` : title;
	}

	// The transition: in every frame the board in both photos is aligned to the same quadrilateral on screen,
	// which moves from its place in the whole view to its place in the close-up. Halfway, one fades out and the other fades in, like a camera pushing in and refocusing.
	async function go(target: 'desk' | 'board') {
		if (!deskStage || !boardStage) {
			view = target;
			return;
		}
		const toBoard = target === 'board';
		hovered = near = null;
		writing = false;
		moving = true;
		view = target;
		nameTab();
		await tick();
		const ds = deskStage;
		const bs = boardStage;
		if (toBoard && boardFit.sweeps) {
			// Come close to the part of the board that was pressed, or else to its middle
			const [x, y] = aimed ?? mapPoint(boardPlane, desk.board.boardQuad, [desk.boardSize[0] / 2, desk.boardSize[1] / 2]);
			boardSweep.to(boardFit.x + x * boardFit.scale - vw / 2, boardFit.y + y * boardFit.scale - vh / 2);
		}
		aimed = null;
		const closeUp = onScreen(desk.board.boardQuad, boardSeen);
		const wide = onScreen(desk.desk.boardQuad, deskSeen);
		const quick = reduceMotion();
		const duration = quick ? 240 : 950;
		const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
		const smooth = (a: number, b: number, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
		for (const s of [ds, bs]) s.style.visibility = 'visible';
		await new Promise<void>((done) => {
			const t0 = performance.now();
			const frame = (now: number) => {
				const raw = Math.min(1, (now - t0) / duration);
				const p = toBoard ? raw : 1 - raw; // 0 = desk, 1 = board
				if (quick) {
					ds.style.opacity = String(1 - p);
					bs.style.opacity = String(p);
				} else {
					const q = lerpQuad(wide, closeUp, ease(p));
					ds.style.transform = warp(desk.desk.boardQuad, shifted(q, deskSweep.x, deskSweep.y));
					bs.style.transform = warp(desk.board.boardQuad, shifted(q, boardSweep.x, boardSweep.y));
					bs.style.opacity = String(smooth(0.3, 0.75, p));
					ds.style.opacity = String(1 - smooth(0.7, 0.95, p));
				}
				if (raw < 1) requestAnimationFrame(frame);
				else done();
			};
			requestAnimationFrame(frame);
		});
		for (const s of [ds, bs]) {
			s.style.removeProperty('visibility');
			s.style.removeProperty('opacity');
		}
		ds.style.transform = fitTransform(deskFit);
		bs.style.transform = fitTransform(boardFit);
		moving = false;
		await tick();
		if (toBoard) {
			document.getElementById('board-back')?.focus({ preventScroll: true });
			if (Date.now() - freshAt > 20_000) freshen(); // Someone may have put up new notes while the desk was in view
		}
		else if (boardObject) buttons[boardObject.id]?.focus({ preventScroll: true });
	}

	function onkeydown(e: KeyboardEvent) {
		touching = false;
		hovered = null; // From here on the focus shows where one is, not a mouse left lying somewhere
		if (e.key !== 'Escape') return;
		if (opened) closePreview();
		else if (writing) stopWriting();
		else if (near !== null) putNear();
		else if (view === 'board' && !moving) leaveBoard();
		else if (crowd && !stepping) stepBack();
		else if (picked) stopPicking();
		else if (plan ? !plan.changed : studio && !studio.changed) putDown();
	}

	// ------------------------------------------------------------ first load
	let introPlayed = false;
	function deskShown() {
		deskLoaded = true;
		if (view === 'desk' && !introPlayed) {
			introPlayed = true;
			intro = true;
			setTimeout(() => (intro = false), 1700);
		}
	}

	/** The photo a phone held upright gets, for the first picture: the page as the server sent it does not know the screen */
	const first = $derived(data.tall ? { size: data.tall.size, keep: data.tall.frame, boardQuad: data.tall.view.boardQuad } : { size: data.size, keep: data.frame, boardQuad: data.desk.boardQuad });

	// Labels go above the object, or below when there is no room above.
	let tagWidth = $state(0);
	const tag = $derived.by(() => {
		if (view !== 'desk' || moving || stepping) return null;
		const at = busy ? hint && { text: hint.text, bbox: [hint.x, hint.y, hint.x, hint.y + 40] } : active && { text: active.label, bbox: active.bbox };
		if (!at) return null;
		const [x0, y0, x1, y1] = at.bbox;
		const cx = deskSeen.x + ((x0 + x1) / 2) * deskSeen.scale;
		const top = deskSeen.y + y0 * deskSeen.scale - lift;
		const bottom = deskSeen.y + y1 * deskSeen.scale - lift;
		const above = top > 70;
		const clear = Math.max(120, tagWidth / 2 + 10); // Long names stay on the screen as well
		return {
			text: at.text,
			x: Math.min(Math.max(cx, clear), (vw || W) - clear),
			y: above ? top - 12 : bottom + 12,
			above
		};
	});
</script>

<svelte:window {onkeydown} onpointerdowncapture={(e) => {
	touching = e.pointerType === 'touch';
	finger = { clientX: e.clientX, clientY: e.clientY };
}} />

<svelte:head>
	<!-- The browser's own bars take the colour of the top of the photo -->
	<meta name="theme-color" content={desk[view].edges.top} />
</svelte:head>

<div
	class={['room', { first: !look }]}
	bind:clientWidth={vw}
	bind:clientHeight={vh}
	style:--desk-w="{first.size[0]}px"
	style:--desk-h="{first.size[1]}px"
	style:--desk-wide="{first.keep[2] - first.keep[0]}px"
	style:--desk-high="{first.keep[3] - first.keep[1]}px"
	style:--desk-cx="{(first.keep[0] + first.keep[2]) / 2}px"
	style:--desk-cy="{(first.keep[1] + first.keep[3]) / 2}px"
	style:--desk-board={planeToQuad(desk.boardSize[0] * UNIT, desk.boardSize[1] * UNIT, first.boardQuad)}
	style:--turn="{TURN}ms"
	style:--board-x="{-Math.max(0, keepBoard[0])}px"
	style:--board-y="{-Math.max(0, keepBoard[1])}px"
	style:--board-high="{Math.min(boardH, keepBoard[3]) - Math.max(0, keepBoard[1])}px"
>
	<h1 class="visually-hidden">{page.data.site.title}</h1>
	<p class="visually-hidden">
		這個網站是一張書桌。一本書是一類文章，相簿是相簿，便利貼是隨筆，抽屜裡是收起來的舊東西，上方的布告欄是留言板。
		用 Tab 鍵走過桌上的東西，按 Enter 先看預覽。
	</p>

	<!-- Where the photo does not fill the window, continue with the colour of its edge -->
	{#each ['desk', 'board'] as const as v}
		{const e = $derived(desk[v].edges)}
		<div
			class={['backdrop', { hidden: (view === 'board') !== (v === 'board') }]}
			style:background-image="linear-gradient(90deg, {e.left}, {e.right}), linear-gradient(180deg, {e.top}, {e.bottom})"
			style:background-blend-mode="soft-light"
		></div>
		{#if ending}
			{const e = $derived(ending.edges[v])}
			<div
				class={['backdrop', 'ending', { fades: ending.fades, hidden: (view === 'board') !== (v === 'board') }]}
				style:background-image="linear-gradient(90deg, {e.left}, {e.right}), linear-gradient(180deg, {e.top}, {e.bottom})"
				style:background-blend-mode="soft-light"
			></div>
		{/if}
	{/each}

	<div
		class={['pan', { sweeps: deskFit.sweeps, away: view !== 'desk' && !moving, still: moving }]}
		bind:this={deskSweep.el}
		style:translate="0 {view === 'desk' ? -lift : 0}px"
		onscroll={deskSweep.look}
		onwheel={(e) => sideways(e, deskSweep)}
	>
	<div class="track" style:width="{deskFit.track[0]}px" style:height="{deskFit.track[1]}px">
	<!-- Whole view: what the mouse points at is decided by the object index image rendered with the photo -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class={["stage", "desk-stage", feather(deskFit, W, H), { away: view !== 'desk' && !moving, moving, developed: deskLoaded, pointing: hovered !== null }]}
		bind:this={deskStage}
		{onpointerdown}
		{onpointermove}
		onpointerup={letGo}
		onpointercancel={letGo}
		onpointerleave={() => (hovered = null)}
		{onclick}
		style:width="{W}px"
		style:height="{H}px"
		style:transform={fitTransform(deskFit)}
		inert={view !== 'desk'}
	>
		<img class="lqip" src={desk.desk.lqip} alt="" aria-hidden="true" />
		<picture>
			<!-- The browser picks the photo for this screen by itself, also before the page has taken over -->
			{#if data.tall && !busy}
				<source media={UPRIGHT} srcset="{data.base}{data.tall.view.avif}" type="image/avif" />
				<source media={UPRIGHT} srcset="{data.base}{data.tall.view.webp}" type="image/webp" />
			{/if}
			<source srcset="{data.base}{data.desk.avif}" type="image/avif" />
			<img
				class={["photo", { ready: deskLoaded }]}
				bind:this={deskPhoto}
				src="{data.base}{data.desk.webp}"
				width={W}
				height={H}
				alt="{TIME_NAMES[desk.time]}窗光下的一張木頭書桌，上方牆上掛著軟木布告欄"
				fetchpriority="high"
				{@attach loaded(deskShown)}
			/>
		</picture>
		{#if ending?.desk}<img class={['photo', 'ending', { fades: ending.fades }]} src={ending.desk} alt="" />{/if}

		{#if desk.tools}
			{const t = $derived(desk.tools)}
			<picture>
				<source srcset="{desk.base}{t.avif}" type="image/avif" />
				<img
					class={['pulled', { sliding }]}
					bind:this={pulledPhoto}
					src="{desk.base}{t.webp}"
					style:left="{t.box[0]}px"
					style:top="{t.box[1]}px"
					width={t.box[2] - t.box[0]}
					height={t.box[3] - t.box[1]}
					alt="左邊的抽屜拉開了，裡面有紙筆、一捲紙膠帶、一罐油漆和刷子、一顆燈泡、一盒擺飾、信封、隨身碟、一顆印章和打開的鎖"
				/>
			</picture>
			{#if ending?.pulled}<img class={['pulled', 'ending', { fades: ending.fades }]} src={ending.pulled} style:left="{t.box[0]}px" style:top="{t.box[1]}px" width={t.box[2] - t.box[0]} height={t.box[3] - t.box[1]} alt="" />{/if}
		{/if}

		{#if kit && studio && desk.tools}
			<kit.Retouch
				{desk}
				tools={desk.tools}
				{studio}
				{toPhoto}
				name={nameOf}
				{picked}
				bind:hint
				bind:paper
				onpick={pick}
				onfail={() => {
					putDown();
					trouble = '這個瀏覽器沒辦法預覽，請換一個瀏覽器。';
				}}
			/>
		{/if}

		{#each studio ? [] : plan ? all.filter((o) => o.kind === 'drawer' || o.kind === 'board') : all as o (o.id)}
			<!-- Once the drawer is open, both drawers are in the same added patch of photo -->
			{const inDrawer = $derived(['tool', 'envelope', 'drawer'].includes(o.kind) && desk.tools)}
			{const call = $derived(plan && (o.kind === 'drawer' ? beckon.drawer : beckon.board))}
			{const lit = $derived(plan ? call : o.id === hovered || o.id === focused || o.id === opened?.id)}
			<!-- The envelope glows softly when photos are waiting in it -->
			{const waits = $derived(!plan && !lit && o.content.type === 'envelope' && o.content.count > 0)}
			{const [mx0, my0, mx1, my1] = $derived(o.maskBox)}
			<div
				class={["glow", o.kind, { on: lit || waits, ready: waits || call === 'ready', intro }]}
				style:left="{mx0}px"
				style:top="{my0}px"
				style:width="{mx1 - mx0}px"
				style:height="{my1 - my0}px"
				aria-hidden="true"
			>
				<div
					class="cut"
					style:mask-image="url({desk.base}{o.mask})"
					style:background-image={inDrawer ? `image-set(url("${desk.base}${inDrawer.avif}") type("image/avif"), url("${desk.base}${inDrawer.webp}") type("image/webp"))` : photoSet('desk')}
					style:background-size={inDrawer ? 'auto' : `${W}px ${H}px`}
					style:background-position="{(inDrawer ? inDrawer.box[0] : 0) - mx0}px {(inDrawer ? inDrawer.box[1] : 0) - my0}px"
				></div>
			</div>
		{/each}

		<!-- When the string lights are taken down, the wall without them goes underneath; the notes lie above it -->
		{#if plan && desk.tools?.unhung}
			{const u = $derived(desk.tools.unhung)}
			<picture>
				<source srcset="{desk.base}{u.avif}" type="image/avif" />
				<img class={['unhung', { on: beckon.unhung }]} src="{desk.base}{u.webp}" style:left="{u.box[0]}px" style:top="{u.box[1]}px" width={u.box[2] - u.box[0]} height={u.box[3] - u.box[1]} alt="" draggable="false" />
			</picture>
		{/if}

		<BoardNotes
			{notes}
			boardSize={desk.boardSize}
			unit={UNIT}
			mode="mini"
			light={studio?.relit ? null : desk.light}
			tint={paper ?? desk.noteTint}
			turning={!!ending}
			cork={desk.cork}
			tape={desk.tape}
			blur={(boardObject?.blur ?? 0) / 2.4 / (desk.desk.boardQuad[1][0] - desk.desk.boardQuad[0][0]) * desk.boardSize[0] * UNIT}
			lit={busy ? !!beckon.board : boardObject ? active?.id === boardObject.id : false}
			transform={planeToQuad(desk.boardSize[0] * UNIT, desk.boardSize[1] * UNIT, desk.desk.boardQuad)}
		/>

		{#if plan && desk.tools}
			<Tape
				{desk}
				tools={desk.tools}
				{plan}
				{toPhoto}
				{objectAt}
				sweeps={deskFit.sweeps}
				edge={(...at) => deskSweep.edge(...at)}
				bind:hint
				bind:beckon
				onboard={enterBoard}
				onshelf={() => (opened = opened ? null : (desk.objects.find((o) => o.kind === 'drawer') ?? null))}
			/>
		{/if}

		<ul class="objects" aria-label="桌上的東西" hidden={busy}>
			{#each ordered as o (o.id)}
				{const [x0, y0, x1, y1] = $derived(o.bbox)}
				<li>
					<button
						type="button"
						data-kind={o.kind}
						bind:this={buttons[o.id]}
						style:left="{x0}px"
						style:top="{y0}px"
						style:width="{x1 - x0}px"
						style:height="{y1 - y0}px"
						aria-label={o.label + ('isDemo' in o.content && o.content.isDemo ? '（示範）' : '')}
						aria-expanded={o.kind === 'board' || (o.kind === 'tool' && o.id !== 'tool-stamp') ? undefined : opened?.id === o.id}
						onmousedown={(e) => {
							// The buttons are rectangles, the objects are not: do not select this one if something else was hit
							if (objectAt(...toPhoto(e.clientX, e.clientY))?.id !== o.id) e.preventDefault();
						}}
						onfocus={() => {
							// After a touch, focus still comes back here for the keyboard, but nothing needs to stay lit
							if (!touching) focused = o.id;
						}}
						onblur={() => (focused = null)}
						onclick={(e) => {
							// A keyboard press (detail is 0) opens it directly; mouse clicks go to the layer above, which uses the index image
							if (e.detail === 0) {
								e.stopPropagation();
								open(o);
							}
						}}
					></button>
				</li>
			{/each}
		</ul>
	</div>
	</div>
	</div>

	<div
		class={['pan', { sweeps: boardFit.sweeps, away: view !== 'board' && !moving, still: moving }]}
		bind:this={boardSweep.el}
		style:translate="0 {view === 'board' ? -lift : 0}px"
		onscroll={boardSweep.look}
		onwheel={(e) => sideways(e, boardSweep)}
	>
	<div class="track" style:width="{boardFit.track[0]}px" style:height="{boardFit.track[1]}px">
	<!-- The board close-up. Clicking an empty spot puts the note being looked at back -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class={["stage", "board-stage", feather(boardFit, boardW, boardH), { away: view !== 'board' && !moving, moving, developed: boardLoaded }]}
		bind:this={boardStage}
		style:width="{boardW}px"
		style:height="{boardH}px"
		style:transform={fitTransform(boardFit)}
		inert={view !== 'board'}
		onclick={() => (near = null)}
	>
		<img class="lqip" src={desk.board.lqip} alt="" aria-hidden="true" />
		<picture>
			<source srcset="{desk.base}{desk.board.avif}" type="image/avif" />
			<img
				class={["photo", { ready: boardLoaded }]}
				bind:this={boardPhoto}
				src="{desk.base}{desk.board.webp}"
				width={boardW}
				height={boardH}
				alt="軟木布告欄的正面特寫"
				loading={initialView === 'board' ? 'eager' : 'lazy'}
				{@attach loaded(() => (boardLoaded = true))}
			/>
		</picture>
		{#if ending?.board}<img class={['photo', 'ending', { fades: ending.fades }]} src={ending.board} alt="" />{/if}
		<BoardNotes
			{notes}
			boardSize={desk.boardSize}
			unit={UNIT}
			light={desk.light}
			tint={desk.noteTint}
			turning={!!ending}
			cork={desk.cork}
			tape={desk.tape}
			{toBoard}
			{landed}
			{near}
			sweeps={boardFit.sweeps}
			edge={(...at) => boardSweep.edge(...at)}
			onmoved={moveNote}
			onopen={(id) => {
				writing = false;
				near = near === id ? null : id;
			}}
			transform={planeToQuad(desk.boardSize[0] * UNIT, desk.boardSize[1] * UNIT, desk.board.boardQuad)}
		/>
	</div>
	</div>
	</div>

	{#if view === 'board' && !moving}
		<nav class="board-nav" aria-label="布告欄">
			<button id="board-back" class="tag-button" type="button" onclick={leaveBoard}>
				<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M18 8.2 C14 7.6 9 8.4 3 8" /><path d="M7.4 3.6 L2.6 8 L7.2 12.6" /></svg>
				回到書桌
			</button>
			{#if desk.tools?.shuffled}
				<button class="tag-button named back" type="button" aria-label="把訪客最近移動的 {desk.tools.shuffled} 張便條紙放回原位" data-name="放回原位・{desk.tools.shuffled} 張" onclick={putNotesBack}><Sketch name="undo" /></button>
			{/if}
			{#if trouble}<p class="tag-note" role="alert">{trouble}</p>{/if}
		</nav>
		{#if writing}
			<NoteWriter bind:draft owner={!!desk.tools} tape={desk.tape} onclose={stopWriting} {onposted} />
		{:else}
			<NotePad {sent} onwrite={write} />
		{/if}
		{#if nearNote}
			<NoteCloseup
				note={nearNote}
				side={nearNote.x + 7 > desk.boardSize[0] / 2 ? 'left' : 'right'}
				owner={!!desk.tools}
				tape={desk.tape}
				onclose={putNear}
				onremove={() => removeNote(nearNote.id)}
				ontorn={async () => {
					near = null;
					await freshen();
					focusOn('#board-back');
				}}
			/>
		{/if}
	{:else if view === 'desk' && !moving && crowd}
		<nav class="board-nav" aria-label="靠近看">
			<button class="tag-button" type="button" onclick={stepBack}>
				<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M18 8.2 C14 7.6 9 8.4 3 8" /><path d="M7.4 3.6 L2.6 8 L7.2 12.6" /></svg>
				整張書桌
			</button>
			{#if trouble}<p class="tag-note" role="alert">{trouble}</p>{/if}
		</nav>
	{:else if view === 'desk' && !moving && (desk.tools || trouble)}
		<OwnerSlip
			photo={polled ?? desk.tools?.photo ?? null}
			src="{data.base}{data.desk.webp}"
			{arrived}
			tape={desk.tape}
			tool={plan ? (boxOpen ? 'decor' : 'tape') : (studio?.tool ?? null)}
			changed={(plan ?? studio)?.changed ?? false}
			color={studio?.looks[lastPicked]?.color ?? '#ffffff'}
			{saving}
			{trouble}
			onsave={plan ? saveArrangement : saveStudio}
			oncancel={putDown}
			onretake={retake}
		/>
	{/if}

	{#if tag}
		<div class={["label", { below: !tag.above }]} bind:offsetWidth={tagWidth} style:left="{tag.x}px" style:top="{tag.y}px" aria-hidden="true">
			<span>{tag.text}</span>
			{#if !busy && active && 'isDemo' in active.content && active.content.isDemo}<span class="demo-stamp">示範</span>{/if}
		</div>
	{/if}

	{#if opened && view === 'desk'}
		<Preview
			object={all.find((o) => o.id === opened?.id) ?? opened}
			side={previewSide}
			{plan}
			waiting={desk.tools?.waiting}
			onputup={putUp}
			onremove={removeNote}
			ontorn={freshen}
			onstamp={stamp}
			{onunlock}
			onclose={closePreview}
		/>
	{:else if kit && plan && boxOpen && view === 'desk' && !moving}
		<kit.DecorBox {plan} call={beckon.drawer} />
	{:else if kit && studio?.tool === 'light'}
		<kit.LightSheet {studio} />
	{:else if kit && studio && picked}
		<kit.PaintSheet {studio} surface={picked} title={nameOf(picked)} kind={desk.objects.find((o) => o.id === picked)?.kind} side={pickedSide} onclose={stopPicking} />
	{/if}
</div>

<style>
	/* This page itself never scrolls: whatever part of the photo leaves the window when enlarged or pushed in is cut off */
	:global(html:has(.room)),
	:global(body:has(.room)) {
		height: 100%;
		overflow: hidden;
	}
	.room {
		position: fixed;
		inset: 0;
		overflow: hidden;
		background: var(--wall);
		contain: strict;
	}
	.backdrop {
		position: absolute;
		inset: 0;
		transition: opacity 500ms ease;
	}
	.backdrop.hidden {
		opacity: 0;
	}
	/* A window onto the photo. On a phone the photo is larger than it and slides below the finger; everywhere else it just fits */
	.pan {
		position: absolute;
		inset: 0;
		overflow: hidden;
		transition: translate 420ms var(--ease-out);
	}
	.pan.sweeps {
		overflow: auto;
		overscroll-behavior: none;
		scrollbar-width: none;
		touch-action: pan-x pan-y pinch-zoom;
		-webkit-tap-highlight-color: transparent;
	}
	.pan.still {
		overflow: hidden;
		transition: none;
	}
	.pan.away {
		visibility: hidden;
	}
	@media (pointer: fine) {
		.pan.sweeps {
			scrollbar-width: thin;
		}
	}
	/* Also keeps the photo from being slid past the desk, onto empty wall */
	.track {
		position: relative;
		min-width: 100%;
		min-height: 100%;
		overflow: clip;
	}
	.stage {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
		overflow: clip;
	}
	/* The page as the server sent it does not know the size of the screen. On a phone, the first picture is already in the right place. The same condition as UPRIGHT */
	@media (max-width: 720px) and (orientation: portrait) {
		.first .stage {
			mask-image: none;
		}
		.first .track {
			width: 100% !important;
			height: 100% !important;
		}
		/* The same sum as fit */
		.first .desk-stage {
			--size: min(tan(atan2(100vw, var(--desk-wide))), tan(atan2(100dvh, var(--desk-high))));
			width: var(--desk-w) !important;
			height: var(--desk-h) !important;
			transform: translate(
					clamp(100vw - var(--desk-w) * var(--size), 50vw - var(--desk-cx) * var(--size), 0px),
					clamp(100dvh - var(--desk-h) * var(--size), 50dvh - var(--desk-cy) * var(--size), 0px)
				)
				scale(var(--size)) !important;
		}
		.first .desk-stage :global(.plane) {
			transform: var(--desk-board) !important;
		}
		.first .desk-stage :is(.pulled, .lqip) {
			visibility: hidden;
		}
		/* The same sum as frameIn */
		.first .board-stage {
			transform: scale(min(1, tan(atan2(100dvh, var(--board-high))))) translate(var(--board-x), var(--board-y)) !important;
		}
	}
	/* Only the blurred placeholder shows until the photo has loaded: notes and outlines appear together once it has developed */
	.stage:not(.developed) :global(.plane),
	.stage:not(.developed) .glow {
		opacity: 0;
	}
	/* While pushing in or out, the photo's edges are softened, so no hard edge shows where the two photos overlap */
	.stage.moving {
		mask-image:
			linear-gradient(90deg, transparent, currentColor 7%, currentColor 93%, transparent),
			linear-gradient(180deg, transparent, currentColor 7%, currentColor 93%, transparent);
		mask-composite: intersect;
	}
	.desk-stage.moving :global(.plane.mini) {
		opacity: 0;
		transition: opacity 250ms ease;
	}
	.stage.feather-x {
		mask-image: linear-gradient(90deg, transparent, currentColor 5%, currentColor 95%, transparent);
	}
	.stage.feather-y {
		mask-image: linear-gradient(180deg, transparent, currentColor 5%, currentColor 95%, transparent);
	}
	.stage.feather-x.feather-y {
		mask-image:
			linear-gradient(90deg, transparent, currentColor 5%, currentColor 95%, transparent),
			linear-gradient(180deg, transparent, currentColor 5%, currentColor 95%, transparent);
		mask-composite: intersect;
	}
	.stage.away {
		visibility: hidden;
		opacity: 0;
		pointer-events: none;
	}
	.lqip,
	.photo {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		user-select: none;
		-webkit-user-drag: none;
	}
	.lqip {
		filter: blur(14px);
		transform: scale(1.03);
	}
	.photo {
		opacity: 0;
	}
	.photo.ready {
		opacity: 1;
		transition: opacity 600ms ease;
	}

	/* The light of the time of day that is over, fading into the new one */
	.ending {
		opacity: 1;
		pointer-events: none;
	}
	.ending.fades {
		opacity: 0;
		transition: opacity var(--turn) ease-in-out;
	}

	.unhung {
		position: absolute;
		opacity: 0;
		pointer-events: none;
		transition: opacity 260ms ease;
	}
	.unhung.on {
		opacity: 1;
	}

	/* The owner's drawer: the patch of photo with it pulled open, already feathered, laid straight on top */
	.pulled {
		position: absolute;
		display: block;
		user-select: none;
		-webkit-user-drag: none;
		pointer-events: none;
	}
	.pulled.sliding {
		animation: pull-out 620ms var(--ease-out) both;
	}
	@keyframes pull-out {
		from {
			opacity: 0;
			clip-path: inset(0 0 62% 0);
		}
		45% {
			opacity: 1;
		}
		to {
			clip-path: inset(0);
		}
	}

	/* What is pointed at lights up along its own outline: a white rim, slightly brighter, and small things are lifted a little */
	.glow {
		position: absolute;
		opacity: 0;
		pointer-events: none;
		transition:
			opacity 200ms ease,
			filter 200ms ease;
	}
	.cut {
		position: absolute;
		inset: 0;
		mask-size: 100% 100%;
		-webkit-mask-size: 100% 100%;
		mask-repeat: no-repeat;
		-webkit-mask-repeat: no-repeat;
		transition:
			transform 260ms var(--ease-out),
			filter 200ms ease;
	}
	.glow.on {
		opacity: 1;
		filter: drop-shadow(0 0 0.7px #fffdf8) drop-shadow(0 0 0.7px #fffdf8) drop-shadow(0 0 7px rgb(255 249 236 / 0.7))
			drop-shadow(1px 5px 6px rgb(40 28 16 / 0.34));
	}
	/* While something is in the hand, the drawer glows softly: it can go in here */
	.glow.on.ready {
		opacity: 0.6;
	}
	.glow.on .cut {
		filter: brightness(1.1) saturate(1.04);
	}
	.glow.on:not(.board, .drawer, .tools) .cut {
		transform: translateY(-2.5px);
	}
	.glow.board.on {
		filter: drop-shadow(0 0 1.5px #fffdf8) drop-shadow(0 0 10px rgb(255 249 236 / 0.6));
	}
	.glow.intro:not(.on) {
		animation: roll-call 1600ms ease both;
	}
	@keyframes roll-call {
		0%,
		100% {
			opacity: 0;
		}
		35%,
		55% {
			opacity: 1;
			filter: drop-shadow(0 0 0.7px #fffdf8) drop-shadow(0 0 0.7px #fffdf8) drop-shadow(0 0 6px rgb(255 249 236 / 0.6));
		}
	}

	.desk-stage.pointing {
		cursor: pointer;
	}
	.objects {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* One transparent button per object, covering its area; focus is shown by the lit outline and the label */
	.objects button {
		position: absolute;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: inherit;
		/* No box on focus: the object's own lit outline and its tag show it */
		outline: none;
		box-shadow: none;
	}

	.label {
		position: absolute;
		z-index: 10;
		display: flex;
		align-items: center;
		gap: 0.6em;
		max-width: min(420px, 80vw);
		padding: 0.3rem 0.8rem 0.35rem 1.55rem;
		background: var(--paper);
		box-shadow: var(--shadow-paper);
		font-size: var(--step-0);
		line-height: 1.5;
		pointer-events: none;
		transform: translate(-50%, -100%) rotate(-1.2deg);
		animation: label-in 220ms var(--ease-out) both;
	}
	/* The hole in the tag: a metal eyelet */
	.label::before {
		content: '';
		position: absolute;
		left: 0.62rem;
		top: 50%;
		width: 7px;
		height: 7px;
		margin-top: -3.5px;
		border-radius: 50%;
		background: var(--wall);
		box-shadow:
			0 0 0 1.5px #b9a27e,
			inset 0 1px 1px rgb(45 32 20 / 0.35);
	}
	.label span:first-child {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.label.below {
		transform: translate(-50%, 0) rotate(1deg);
	}
	@keyframes label-in {
		from {
			opacity: 0;
			translate: 0 4px;
		}
	}

	.back {
		padding: 0.5rem 0.65rem;
	}
	.back :global(svg) {
		width: 1.6em;
		height: 1.6em;
	}
	.board-nav {
		animation: label-in 260ms var(--ease-out) both;
		position: absolute;
		top: calc(clamp(16px, 3vh, 32px) + env(safe-area-inset-top));
		left: calc(clamp(16px, 3vw, 40px) + env(safe-area-inset-left));
		z-index: 10;
		display: flex;
		align-items: center;
		gap: 14px;
	}
</style>

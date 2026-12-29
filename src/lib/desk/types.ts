/** The shapes of the home page's data, shared by the server and the browser. */
import type { Proof, Setting } from './darkroom';
import type { Camera, Item } from './layout';
import type { Time } from './light';
import type { PieceKind } from './names';
import type { NoteKind } from './notes';

export type Quad = [[number, number], [number, number], [number, number], [number, number]];

export interface ViewImage {
	avif: string;
	webp: string;
	lqip: string;
	/** The average colour along each edge of the photo */
	edges: { left: string; right: string; top: string; bottom: string };
	boardQuad: Quad;
}

/** An article in the contents of its book */
export interface Chapter {
	title: string;
	date: string;
	href: string;
	isDemo: boolean;
}

export interface BookItem {
	type: 'book';
	title: string;
	href: string;
	/** The newest few */
	articles: Chapter[];
	count: number;
	isDemo: boolean;
}

export interface EssayItem {
	type: 'essay';
	html: string;
	excerpt: string;
	date: string;
	href: string;
	isDemo: boolean;
}

export interface Photo {
	src: string;
	/** The small image for grids and previews */
	small: string;
	width: number;
	height: number;
	caption: string;
}

export interface AlbumItem {
	type: 'album';
	title: string;
	description: string;
	date: string;
	href: string;
	photos: Photo[];
	count: number;
	isDemo: boolean;
}

export interface DrawerItem {
	type: 'drawer';
	items: { kind: PieceKind; title: string; /** A date, or how much is in it */ detail: string; href: string; isDemo: boolean }[];
}

export interface BoardItem {
	type: 'board';
	count: number;
}

/** The locked drawer on the left */
export interface LockItem {
	type: 'lock';
}

export type ToolName = 'write' | 'tape' | 'decor' | 'paint' | 'light' | 'usb' | 'stamp' | 'lock';
export interface ToolItem {
	type: 'tool';
	tool: ToolName;
}

/** How a piece of content looks on the desk. When arranging with the tape, those not on the desk can be taken out of the right drawer */
export interface Thing {
	kind: PieceKind | 'decor';
	title: string;
	object: Item;
}

/** The envelope in the drawer: photos sent by visitors, waiting for the owner */
export interface EnvelopeItem {
	type: 'envelope';
	count: number;
}

export interface WaitingPhoto {
	id: number;
	src: string;
	width: number;
	height: number;
	caption: string;
	authorName: string;
}

/** Decorations on the desk: only the owner can touch them, when moving things */
export interface DecorItem {
	type: 'decor';
}

export type Content = BookItem | EssayItem | AlbumItem | DrawerItem | BoardItem | LockItem | ToolItem | EnvelopeItem | DecorItem;

export interface PhotoStatus {
	/** fresh: the photo shows the desk as it is; stale: the desk was changed but not reshot; shooting: a photo is being taken; failed: the last one failed */
	state: 'fresh' | 'stale' | 'shooting' | 'failed';
	/** Roughly how many minutes are left */
	minutes?: number;
	/** How far along it is, 0 to 1; the instant photo develops accordingly */
	progress?: number;
	version: string | null;
}

/** What exists only while the drawer is open, sent to the owner only. */
export interface Tools {
	avif: string;
	webp: string;
	/** The area of the open drawer in the photo */
	box: [number, number, number, number];
	hit: string;
	objects: DeskObject[];
	/** The empty desk top, placed behind things being moved with the tape */
	bare: { avif: string; webp: string; box: [number, number, number, number] };
	/** The decorations in the photo */
	decor: DeskObject[];
	/** The top edge of the board without the string lights; absent if they are not in the photo */
	unhung?: { avif: string; webp: string; box: [number, number, number, number] };
	photo: PhotoStatus;
	/** For the brush and the light bulb: the preview film, the colours and light in the photo, and what the owner wants now */
	studio: { proof: Proof; was: Setting; now: Setting } | null;
	camera: Camera;
	/** The arrangement in the photo, and the one the owner has now; they may differ until a new photo is done */
	photographed: Item[];
	items: Item[];
	/** All content, whether on the desk now or not */
	things: Thing[];
	/** Photos waiting in the envelope */
	waiting: WaitingPhoto[];
	/** How many notes visitors moved recently, which can be put back */
	shuffled: number;
}

/** Where a thing is in one photo */
export interface Place {
	id: string;
	/** Its id in the hit map */
	index: number;
	/** The depth-of-field blur of this object in the photo (pixels) */
	blur: number;
	bbox: [number, number, number, number];
	mask: string;
	maskBox: [number, number, number, number];
	centroid: [number, number];
}

export interface DeskObject extends Place {
	kind: string;
	/** The object's colour in the scene, which the preview borrows as its accent */
	color: string | null;
	label: string;
	content: Content;
}

export interface Note {
	id: number;
	kind: NoteKind;
	html: string;
	excerpt: string;
	payload: Record<string, unknown> | null;
	color: string;
	x: number;
	y: number;
	rotation: number;
	authorName: string;
	/** Put up by the owner */
	isOwner: boolean;
	date: string;
	isDemo: boolean;
}

/** The same desk photographed from higher up, for phones held upright */
export interface TallPhoto {
	size: [number, number];
	/** What has to stay in view: the desk down to its feet, and the board */
	frame: [number, number, number, number];
	view: ViewImage;
	hit: { image: string; scale: number };
	objects: Place[];
	/** The owner's drawer pulled open; null for visitors */
	tools: { avif: string; webp: string; box: [number, number, number, number]; hit: string; objects: Place[] } | null;
}

export interface Desk {
	base: string;
	size: [number, number];
	/** The composed frame within the photo (the photo has an extra margin around it) */
	frame: [number, number, number, number];
	/** The light map of the cork (grey 128 = average brightness), which gives the notes the light of the scene */
	light: string | null;
	/** The colour of white paper under this light; notes are multiplied by it, so they do not glow at night */
	noteTint: string;
	/** The colour of the cork in the photo */
	cork: string;
	/** What time of day it is in the photo */
	time: Time;
	/** In how many milliseconds the light changes; null when it does not follow the clock */
	left: number | null;
	desk: ViewImage;
	board: ViewImage;
	hit: { image: string; scale: number };
	boardSize: [number, number];
	objects: DeskObject[];
	notes: Note[];
	/** The colour of the owner's washi tape: used in the drawer, on things that were moved and on the owner's notes */
	tape: string;
	/** Only while the owner's drawer is open; null for visitors */
	tools: Tools | null;
	/** Missing until the first photo taken after 2026-12-26 */
	tall: TallPhoto | null;
}

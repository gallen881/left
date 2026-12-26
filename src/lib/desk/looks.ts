import { DECOR } from './decor.ts';

/**
 * Every surface whose colour and material the owner can change. Shared by the browser (the brush), the server (saving) and the render script.
 * Fixed surfaces are named by their place in the scene file (room.wall); books, albums and sticky notes use their own id.
 */
export type Material = 'plaster' | 'oak' | 'paint' | 'linen' | 'cloth' | 'leather' | 'cork' | 'brass' | 'paper' | 'glow';

export interface Look {
	color: string;
	material: Material;
}

export type Looks = Record<string, Look>;

interface Surface {
	name: string;
	/** Which materials it can have, three at most: the grain image for the preview stores one per colour channel */
	kinds: Material[];
}

export const PLACES: Record<string, Surface> = {
	'room.wall': { name: '牆', kinds: ['plaster', 'oak', 'linen'] },
	'room.floor': { name: '地板', kinds: ['oak', 'paint', 'cloth'] },
	'desk.top': { name: '桌子', kinds: ['oak', 'paint'] },
	'desk.drawers': { name: '抽屜', kinds: ['oak', 'paint'] },
	'desk.knobs': { name: '把手', kinds: ['brass', 'oak', 'paint'] },
	'board.frame': { name: '布告欄的框', kinds: ['oak', 'paint', 'brass'] },
	'board.surface': { name: '布告欄', kinds: ['cork', 'cloth', 'linen'] },
	'toolDrawer.lining': { name: '抽屜的襯布', kinds: ['cloth', 'linen', 'leather'] },
	'toolDrawer.tape': { name: '紙膠帶', kinds: ['paper'] },
	'toolDrawer.lock': { name: '鎖', kinds: ['brass'] }
};

export const kindsOf = (id: string, thing?: string): Material[] => PLACES[id]?.kinds ?? DECOR[id]?.kinds ?? (thing === 'sticky' ? ['paper'] : ['cloth', 'linen', 'leather']);

export const MATERIAL_NAMES: Record<Material, string> = {
	plaster: '灰泥',
	oak: '木頭',
	paint: '油漆',
	linen: '麻布',
	cloth: '絨布',
	leather: '皮革',
	cork: '軟木',
	brass: '金屬',
	paper: '紙',
	glow: '燈光'
};

const FABRIC = ['#efe7d6', '#c8b38c', '#c98f7c', '#b0634a', '#7b8c78', '#4f7672', '#3f5468', '#7d6a86', '#5a4a3f', '#2f2d30'];
/** Ten handy colours to start with for each material; mix your own for anything else. */
export const PALETTE: Record<Material, string[]> = {
	plaster: ['#f3f0ea', '#e6e3dd', '#e9dcc8', '#e3c7b6', '#d3b0a4', '#cdd5c6', '#a9b8a8', '#bccad3', '#7f8f9c', '#4b5158'],
	oak: ['#ead6b4', '#cfae86', '#c8a47a', '#b58c61', '#a5764b', '#8f6b4c', '#7a4a32', '#5c4130', '#45342b', '#2f2926'],
	paint: ['#f4f1ea', '#e2d3b8', '#e0b34f', '#d98f6a', '#b0503f', '#d8a7ab', '#8fa58c', '#4f7672', '#3f5f7d', '#2f3338'],
	linen: FABRIC,
	cloth: FABRIC,
	leather: ['#d9c3a0', '#c08a55', '#a5673c', '#8a4632', '#6b3b2c', '#5b6248', '#3e5550', '#36475a', '#4a3b35', '#262424'],
	cork: ['#dcc096', '#cfa878', '#c39a6b', '#b1845a', '#9a6f4a', '#835a3c', '#a59a88', '#7d7468', '#5f5047', '#3f3732'],
	brass: ['#d8b25e', '#c79a4b', '#b88a4e', '#a9743c', '#c98a6b', '#a85f44', '#d6d4ce', '#a3a19c', '#6c6964', '#33302e'],
	paper: ['#f6f1e4', '#f1e3a8', '#f0c987', '#f2cfc4', '#e9b3ac', '#dccbe6', '#cfdcec', '#a9c4d6', '#cfe3d6', '#8fb3a6'],
	glow: ['#ffd9a8', '#fff1dc', '#ffb870', '#ffe08a', '#ffb3c4', '#ff8f9c', '#d8b8ff', '#a8c8ff', '#a8ecd8', '#c8f0a0']
};

export const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v);

/** The parts of the scene file that concern looks */
interface Painted {
	objects: { id: string; kind: string; cover?: { color: string; material: string }; paper?: { color: string }; [look: string]: unknown }[];
	[section: string]: unknown;
}

/** Reads how every surface looks now, including things on the desk but not those put away in the drawer. */
export function readLooks(scene: Painted): Looks {
	const looks: Looks = {};
	for (const [id, { kinds }] of Object.entries(PLACES)) {
		const [section, key] = id.split('.');
		const now = (scene[section] as Record<string, unknown> | undefined)?.[key];
		if (typeof now === 'string') looks[id] = { color: now, material: kinds[0] };
		else if (now) looks[id] = { ...(now as Look) };
	}
	for (const o of scene.objects) {
		const [first] = kindsOf(o.id, o.kind);
		looks[o.id] = o.paper ? { color: o.paper.color, material: first } : { color: o.cover?.color ?? '#c8b38c', material: (o.cover?.material as Material) ?? first };
	}
	return looks;
}

/** Writes new looks into the scene. Anything invalid (no such surface, a material it cannot have, not a colour) returns false, and the scene is never left half changed. */
export function paint(scene: Painted, wanted: unknown): boolean {
	if (!wanted || typeof wanted !== 'object') return false;
	const now = readLooks(scene);
	const things = new Map(scene.objects.map((o) => [o.id, o]));
	const list = Object.entries(wanted as Record<string, Partial<Look> | null>);
	for (const [id, look] of list) if (!Object.hasOwn(now, id) || !isColor(look?.color) || !kindsOf(id, things.get(id)?.kind).includes(look.material as Material)) return false;
	for (const [id, look] of list) {
		const { color, material } = look as Look;
		const thing = things.get(id);
		if (thing?.paper) thing.paper = { ...thing.paper, color };
		else if (thing) thing.cover = { ...thing.cover, color, material };
		else {
			const [section, key] = id.split('.');
			const holder = scene[section] as Record<string, unknown>;
			holder[key] = typeof holder[key] === 'string' ? color : { ...(holder[key] as object), color, material };
		}
	}
	return true;
}

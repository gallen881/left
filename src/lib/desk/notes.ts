/** The common rules for notes: the browser, when writing, and the server, when receiving, read the same ones. */
export type NoteKind = 'text' | 'doodle' | 'sticker' | 'image';

/** The paper colours in the note pad */
export const PAPERS = [
	{ color: '#f3e3a1', name: '黃色' },
	{ color: '#cfe5d6', name: '綠色' },
	{ color: '#f3cfc6', name: '粉紅色' },
	{ color: '#cfdfee', name: '藍色' },
	{ color: '#f6f2ea', name: '白色' }
];

export const STICKERS = { star: '星星', heart: '愛心', flower: '小花', sprout: '新芽', cat: '貓', cup: '熱茶', moon: '月亮', smile: '笑臉' } as const;
export type StickerName = keyof typeof STICKERS;

/** Length limits; ink is the number of characters in all strokes of a doodle together */
export const LIMIT = { text: 300, caption: 40, name: 16, ink: 24_000 };

/** A half-written note. Each of the four kinds is kept, so switching between them loses nothing */
export interface NoteDraft {
	kind: NoteKind;
	color: string;
	name: string;
	text: string;
	caption: string;
	strokes: string[];
	sticker: StickerName;
	photo: { blob: Blob; url: string } | null;
}

export const blankNote = (name = ''): NoteDraft => ({ kind: 'text', color: PAPERS[0].color, name, text: '', caption: '', strokes: [], sticker: 'star', photo: null });

/** Roughly how many cm a note takes up. The height follows the content; this is an approximation used only to find free space */
export function roughSize(kind: NoteKind, length = 0): [number, number] {
	if (kind === 'sticker') return [9, 9];
	if (kind === 'image') return [11, length ? 17 : 15];
	if (kind === 'doodle') return [14, 18.5];
	return [14, Math.min(19, Math.max(12, 6.5 + 2.4 * Math.ceil(length / 7)))];
}

/** The emptiest place on the cork: covers other notes as little as possible, and picks at random among equally empty places. */
export function openSpot(board: [number, number], [w, h]: [number, number], taken: { x: number; y: number; w: number; h: number }[]): [number, number] {
	let best: [number, number] = [0, 0];
	let least = Infinity;
	for (let y = 1; y <= board[1] - h - 1; y += 1.5)
		for (let x = 1; x <= board[0] - w - 1; x += 1.5) {
			let cost = Math.random();
			for (const t of taken) {
				// Leave 1 cm more all around, so it does not sit right at the edge
				const across = Math.min(x + w + 1, t.x + t.w) - Math.max(x - 1, t.x);
				const down = Math.min(y + h + 1, t.y + t.h) - Math.max(y - 1, t.y);
				if (across > 0 && down > 0) cost += across * down;
			}
			if (cost < least) [best, least] = [[x, y], cost];
		}
	return best;
}

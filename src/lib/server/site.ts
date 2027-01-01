// The site's name and its owner's, the icon, and what a link to the site looks like elsewhere. The owner changes them with the stamp in the drawer.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CARD, DESCRIPTION_MAX, ICON, OWNER_MAX, TITLE_MAX, UNNAMED, type Site } from '#lib/site.ts';
import { DATA_DIR } from './db';
import { currentRender, mediaUrl } from './desk';
import { toCard, toIcon } from './images';

/** Only what the owner changed. The pictures are files in data/media */
interface Saved {
	title?: string;
	owner?: string;
	description?: string;
	icon?: string;
	card?: string;
}

const FILE = path.join(DATA_DIR, 'site.json');
const MEDIA = path.join(DATA_DIR, 'media');

function read(): Saved {
	if (!existsSync(FILE)) return {};
	try {
		return JSON.parse(readFileSync(FILE, 'utf8')) ?? {};
	} catch (e) {
		console.error('The name of the site cannot be read:', e); // Every page needs it, so go on without
		return {};
	}
}

export function readSite(): Site {
	const { title, owner, description, icon, card } = read();
	const version = currentRender()?.version;
	return {
		title: title || UNNAMED.title,
		owner: owner || UNNAMED.owner,
		description: description || UNNAMED.description,
		icon: icon ? mediaUrl(icon) : null,
		card: card ? mediaUrl(card) : null,
		photo: version ? `/card/${version}.jpg` : null
	};
}

/** The last one made; there is only one photo at a time */
let desk: { version: string; picture: Promise<Buffer | null> } | null = null;

/** The photo of the desk, cut to the shape of a card. Made when the first link is shared. */
export function deskCard(): Promise<Buffer | null> {
	const m = currentRender();
	if (!m) return Promise.resolve(null);
	if (desk?.version !== m.version) {
		const picture = readFile(path.join(DATA_DIR, 'renders', m.version, m.views.desk.webp)).then((photo) => toCard(photo, m.frame), () => null);
		desk = { version: m.version, picture };
	}
	return desk.picture;
}

const oneLine = (text: string) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim();
const PICTURE = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Saves what was sent. Returns an error message, or null on success. */
export async function stampSite(wanted: Record<string, unknown>): Promise<string | null> {
	const before = read();
	const next = { ...before };
	for (const [key, most, what] of [['title', TITLE_MAX, '名字'], ['owner', OWNER_MAX, '主人的名字'], ['description', DESCRIPTION_MAX, '介紹']] as const) {
		const text = wanted[key];
		if (text === undefined) continue;
		if (typeof text !== 'string') return '收到的名字看不懂。';
		const clean = oneLine(text);
		if ([...clean].length > most) return `${what}最多 ${most} 個字。`;
		next[key] = clean || undefined;
	}
	const pictures: { file: string; data: Buffer }[] = [];
	for (const [key, make, type] of [['icon', toIcon, 'png'], ['card', toCard, 'jpg']] as const) {
		const picture = wanted[key];
		if (picture === undefined) continue;
		next[key] = undefined;
		if (picture === null) continue;
		const [, base64] = (typeof picture === 'string' && picture.match(PICTURE)) || [];
		const data = base64 ? await make(Buffer.from(base64, 'base64')) : null;
		if (!data) return '這張圖打不開，請換一張。';
		// A new name each time: browsers and chats keep the old picture under the old one
		pictures.push({ file: (next[key] = `site/${key}-${randomBytes(6).toString('hex')}.${type}`), data });
	}
	mkdirSync(path.join(MEDIA, 'site'), { recursive: true });
	for (const { file, data } of pictures) writeFileSync(path.join(MEDIA, file), data);
	writeFileSync(`${FILE}.tmp`, JSON.stringify(next, null, '\t'));
	renameSync(`${FILE}.tmp`, FILE);
	for (const key of ['icon', 'card'] as const) if (before[key] && before[key] !== next[key]) rmSync(path.join(MEDIA, before[key]), { force: true });
	return null;
}

// Photos added by the owner: in albums, and in articles and essays.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { eq, like } from 'drizzle-orm';
import sharp from 'sharp';
import { SMALL, smallOf } from '#lib/photos.ts';
import { DATA_DIR, db, schema } from './db';

const MEDIA = path.join(DATA_DIR, 'media');
const NAME = /^photos\/[0-9a-f]{12}-(\d+)x(\d+)\.webp$/;
const MOST = 12_000_000;

/** Photos arriving in pieces that are not complete yet. Only the owner can send them, so memory is enough; drop them when nothing follows for too long. */
const arriving = new Map<string, { pieces: Buffer[]; size: number; seen: number }>();

/** Takes one piece. Saves and returns the file name when complete, null when not complete yet, or the reason when something is wrong. */
export async function receivePhoto(upload: string, at: number, total: number, piece: Buffer): Promise<{ file: string } | { message: string } | null> {
	const now = Date.now();
	for (const [id, a] of arriving) if (now - a.seen > 10 * 60_000) arriving.delete(id);
	if (!/^[0-9a-f]{16,64}$/.test(upload) || !(total > 0)) return { message: '相片沒有傳好，請再試一次。' };
	if (total > MOST) return { message: '這張相片太大了，請先縮小。' };
	if (at === 0) arriving.set(upload, { pieces: [], size: 0, seen: now });
	const a = arriving.get(upload);
	if (!a || a.size !== at || at + piece.length > total) return { message: '相片沒有傳好，請再試一次。' };
	a.pieces.push(piece);
	a.size += piece.length;
	a.seen = now;
	if (a.size < total) return null;
	arriving.delete(upload);
	return (await develop(Buffer.concat(a.pieces))) ?? { message: '這張相片打不開，請換一張。' };
}

/** Saves it as WebP, one large and one small, turned upright and without extra data such as the place it was taken. */
async function develop(original: Buffer): Promise<{ file: string } | null> {
	try {
		const image = sharp(original, { limitInputPixels: 100_000_000 });
		if (!['jpeg', 'png', 'webp', 'gif', 'heif'].includes((await image.metadata()).format ?? '')) return null;
		const fit = { fit: 'inside', withoutEnlargement: true } as const;
		const large = await image.rotate().resize(2400, 2400, fit).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
		const small = await sharp(large.data).resize(SMALL, SMALL, fit).webp({ quality: 80 }).toBuffer();
		const file = `photos/${randomBytes(6).toString('hex')}-${large.info.width}x${large.info.height}.webp`;
		mkdirSync(path.join(MEDIA, 'photos'), { recursive: true });
		writeFileSync(path.join(MEDIA, smallOf(file)), small);
		writeFileSync(path.join(MEDIA, file), large.data);
		return { file };
	} catch {
		return null;
	}
}

/** The size in the file name; null if it was not saved here or the file no longer exists. */
export function photoSize(file: string): { width: number; height: number } | null {
	const [, w, h] = file.match(NAME) ?? [];
	return w && existsSync(path.join(MEDIA, file)) ? { width: Number(w), height: Number(h) } : null;
}

/** Which photos the text contains. */
export const photosIn = (body: string) => [...body.matchAll(/\/media\/(photos\/[\w-]+\.webp)/g)].map((m) => m[1]);

/** Whether an album, an article or an essay has this photo. */
function inUse(file: string): boolean {
	const { photos, articles, essays } = schema;
	const either = `%${file.replace(/\.webp$/, '')}%`; // The text may have the large one or the small one
	return !!(
		db.select({ id: photos.id }).from(photos).where(eq(photos.file, file)).get() ??
		db.select({ id: articles.id }).from(articles).where(like(articles.body, either)).get() ??
		db.select({ id: essays.id }).from(essays).where(like(essays.body, either)).get()
	);
}

/** Whether visitors may have this file. A photo that is not published yet, or was taken out again, stays in the folder but is only for the owner. */
export function isPublic(relative: string): boolean {
	const file = path.posix.normalize(relative).replace(/-s\.webp$/, '.webp');
	return !file.startsWith('photos/') || (photoSize(file) !== null && inUse(file));
}

/** Deletes photo files, keeping those still used elsewhere. */
export function discardPhotos(files: string[]) {
	for (const file of new Set(files)) {
		if (inUse(file)) continue;
		for (const f of new Set([file, smallOf(file)])) rmSync(path.join(MEDIA, f), { force: true });
	}
}

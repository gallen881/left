import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { error } from '@sveltejs/kit';

const TYPES: Record<string, string> = {
	'.avif': 'image/avif',
	'.webp': 'image/webp',
	'.png': 'image/png',
	'.jpg': 'image/jpeg'
};

/** Sends a file from a folder; refuses any path that leaves that folder. */
export async function sendFile(root: string, relative: string, cacheControl: string): Promise<Response> {
	const type = TYPES[path.extname(relative).toLowerCase()];
	const full = path.resolve(root, relative);
	if (!type || !full.startsWith(root + path.sep) || relative.split('/').some((p) => p.startsWith('.'))) {
		error(404, '找不到這個檔案');
	}
	try {
		const body = await readFile(full);
		return new Response(body, {
			headers: { 'content-type': type, 'cache-control': cacheControl, 'content-length': String(body.length) }
		});
	} catch {
		error(404, '找不到這個檔案');
	}
}

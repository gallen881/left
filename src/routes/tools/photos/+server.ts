import { error, json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth.ts';
import { receivePhoto } from '#lib/server/photos.ts';
import type { RequestHandler } from './$types';

/** Receives photos. They arrive in small pieces, so the size limits of the server and the reverse proxy need not be raised. */
export const POST: RequestHandler = async ({ request, url, locals }) => {
	requireAdmin(locals);
	const n = (name: string) => Number(url.searchParams.get(name));
	const piece = Buffer.from(await request.arrayBuffer());
	const got = await receivePhoto(url.searchParams.get('upload') ?? '', n('at'), n('of'), piece);
	if (got && 'message' in got) error(400, got.message);
	return json(got ?? {});
};

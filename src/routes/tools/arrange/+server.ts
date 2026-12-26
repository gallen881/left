import { error, json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth.ts';
import { photoStatus, takePhoto } from '#lib/server/photo.ts';
import { arrange } from '#lib/server/scene.ts';
import type { RequestHandler } from './$types';

/** The tape is pressed down: save the new position of everything on the desk, then take a new photo. */
export const PUT: RequestHandler = async ({ request, locals }) => {
	requireAdmin(locals);
	const body = await request.json().catch(() => null);
	const problem = arrange(body?.objects);
	if (problem) error(400, problem);
	if (photoStatus().state !== 'fresh') takePhoto();
	return json(photoStatus());
};

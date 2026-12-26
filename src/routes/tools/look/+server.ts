import { error, json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth.ts';
import { photoStatus, takePhoto } from '#lib/server/photo.ts';
import { redecorate } from '#lib/server/scene.ts';
import type { RequestHandler } from './$types';

/** Painting or light is done: save the new colours, materials or light, then take a new photo. */
export const PUT: RequestHandler = async ({ request, locals }) => {
	requireAdmin(locals);
	const body = await request.json().catch(() => null);
	const problem = redecorate(body ?? {});
	if (problem) error(400, problem);
	if (photoStatus().state !== 'fresh') takePhoto();
	return json(photoStatus());
};

import { json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth.ts';
import { photoStatus, takePhoto } from '#lib/server/photo.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
	requireAdmin(locals);
	return json(photoStatus());
};

/** Take the photo again (the last one failed, or the site restarted halfway). */
export const POST: RequestHandler = ({ locals }) => {
	requireAdmin(locals);
	takePhoto();
	return json(photoStatus());
};

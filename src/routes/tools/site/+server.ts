import { error, json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth.ts';
import { stampSite } from '#lib/server/site.ts';
import type { RequestHandler } from './$types';

/** The stamp: saves the site's name, its owner's, the icon, and the text and picture on the card of a link. Shown everywhere at once. */
export const PUT: RequestHandler = async ({ request, locals }) => {
	requireAdmin(locals);
	const problem = await stampSite((await request.json().catch(() => null)) ?? {});
	if (problem) error(400, problem);
	return json({});
};

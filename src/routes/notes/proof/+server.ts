import { json } from '@sveltejs/kit';
import { LIMIT } from '#lib/desk/notes.ts';
import { noteHtml } from '#lib/server/markdown.ts';
import type { RequestHandler } from './$types';

/** A preview before putting it up, since it cannot be changed afterwards. */
export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json().catch(() => null);
	return json({ html: noteHtml(String(body?.text ?? '').slice(0, LIMIT.text * 2)) });
};

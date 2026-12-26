import { json } from '@sveltejs/kit';
import { moveNote, refused } from '#lib/server/notes.ts';
import type { RequestHandler } from './$types';

/** Moves a note on the board. Anyone may do this. */
export const PATCH: RequestHandler = async ({ request, params, locals, getClientAddress }) => {
	const body = await request.json().catch(() => null);
	const result = moveNote(Number(params.id), body?.x, body?.y, getClientAddress(), locals.admin);
	return refused(result) ? json({ message: result.message }, { status: result.status }) : json({});
};

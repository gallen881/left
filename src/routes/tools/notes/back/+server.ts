import { json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth.ts';
import { putNotesBack } from '#lib/server/notes.ts';
import type { RequestHandler } from './$types';

/** Puts the notes visitors moved recently back where they were. */
export const POST: RequestHandler = ({ locals }) => {
	requireAdmin(locals);
	putNotesBack();
	return json({});
};

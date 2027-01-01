import { json } from '@sveltejs/kit';
import { postNote, refused } from '#lib/server/notes.ts';
import { readSite } from '#lib/server/site.ts';
import type { RequestHandler } from './$types';

/** Puts up a note. No login needed; photos from visitors wait for the owner to look at them. */
export const POST: RequestHandler = async ({ request, locals, getClientAddress }) => {
	const form = await request.formData().catch(() => null);
	if (!form) return json({ message: '這張便條紙太大了，貼不上去。' }, { status: 413 });
	const result = await postNote(form, getClientAddress(), locals.admin, readSite().owner);
	return refused(result) ? json({ message: result.message }, { status: result.status }) : json(result, { status: 201 });
};

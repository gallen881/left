import { error, json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth.ts';
import { sendFile } from '#lib/server/files.ts';
import { putUpPhoto, tearNote, WAITING_DIR, waitingFile } from '#lib/server/notes.ts';
import type { RequestHandler } from './$types';

const gone = () => error(404, '這張便條紙已經不在了。');

/** A photo in the envelope; only the owner can see it until it is put up. */
export const GET: RequestHandler = ({ params, locals }) => {
	requireAdmin(locals);
	return sendFile(WAITING_DIR, waitingFile(Number(params.id)) ?? gone(), 'private, no-store');
};

/** Reviewed: put it on the board. */
export const POST: RequestHandler = ({ params, locals }) => {
	requireAdmin(locals);
	if (!putUpPhoto(Number(params.id))) gone();
	return json({});
};

/** Tears up a note, or throws away a photo in the envelope. */
export const DELETE: RequestHandler = ({ params, locals }) => {
	requireAdmin(locals);
	if (!tearNote(Number(params.id))) gone();
	return json({});
};

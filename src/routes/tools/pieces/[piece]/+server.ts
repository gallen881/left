import { error, json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth.ts';
import { tearPiece } from '#lib/server/pieces.ts';
import type { RequestHandler } from './$types';

/** Tears up an article, an essay or an album. */
export const DELETE: RequestHandler = ({ params, locals }) => {
	requireAdmin(locals);
	if (!tearPiece(params.piece)) error(404, '這一篇已經不在了。');
	return json({});
};

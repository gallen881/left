import path from 'node:path';
import { error } from '@sveltejs/kit';
import { DATA_DIR } from '#lib/server/db/index.ts';
import { sendFile } from '#lib/server/files.ts';
import { isPublic } from '#lib/server/photos.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, locals }) => {
	const shown = isPublic(params.path);
	if (!shown && !locals.admin) error(404, '找不到這個檔案');
	return sendFile(path.join(DATA_DIR, 'media'), params.path, shown ? 'public, max-age=86400' : 'private, no-store');
};

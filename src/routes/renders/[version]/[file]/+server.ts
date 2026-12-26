import path from 'node:path';
import { error } from '@sveltejs/kit';
import { DATA_DIR } from '#lib/server/db/index.ts';
import { sendFile } from '#lib/server/files.ts';
import type { RequestHandler } from './$types';

// Every rendered version has its own folder and its content never changes, so browsers may cache it forever.
export const GET: RequestHandler = ({ params }) => {
	if (!/^\d{8}T\d{6}$/.test(params.version) || !/^[a-z0-9-]+\.(avif|webp|png)$/.test(params.file)) {
		error(404, '找不到這個檔案');
	}
	return sendFile(path.join(DATA_DIR, 'renders'), `${params.version}/${params.file}`, 'public, max-age=31536000, immutable');
};

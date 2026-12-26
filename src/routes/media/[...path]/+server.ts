import path from 'node:path';
import { DATA_DIR } from '#lib/server/db/index.ts';
import { sendFile } from '#lib/server/files.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) =>
	sendFile(path.join(DATA_DIR, 'media'), params.path, 'public, max-age=86400');

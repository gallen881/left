import { Readable } from 'node:stream';
import { redirect } from '@sveltejs/kit';
import { articleFiles, isoDate } from '#lib/server/take-away.ts';
import { zip } from '#lib/server/zip.ts';
import type { RequestHandler } from './$types';

/** All articles as .md files in one archive. The browser comes here directly, so when the drawer has locked itself it goes to the door instead. */
export const GET: RequestHandler = ({ locals }) => {
	if (!locals.admin) redirect(303, '/login');
	const name = `articles-${isoDate(new Date())}.zip`;
	return new Response(Readable.toWeb(Readable.from(zip(articleFiles()))) as ReadableStream, {
		headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'private, no-store' }
	});
};

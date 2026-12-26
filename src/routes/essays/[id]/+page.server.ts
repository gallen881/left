import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { formatDate, sceneColor } from '#lib/server/desk.ts';
import { articleHtml, plain } from '#lib/server/markdown.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals }) => {
	const id = Number(params.id);
	const e = Number.isInteger(id) ? db.select().from(schema.essays).where(eq(schema.essays.id, id)).get() : undefined;
	if (!e) error(404, '桌上沒有這張便利貼');
	return {
		excerpt: plain(e.body, 24),
		date: formatDate(e.publishedAt),
		html: articleHtml(e.body),
		isDemo: e.isDemo,
		edit: locals.admin ? `/write/essay-${e.id}` : null,
		paper: sceneColor('essay', e)
	};
};

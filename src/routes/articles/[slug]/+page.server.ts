import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { formatDate, sceneColor } from '#lib/server/desk.ts';
import { articleHtml } from '#lib/server/markdown.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals }) => {
	const a = db.select().from(schema.articles).where(eq(schema.articles.slug, params.slug)).get();
	if (!a) error(404, '桌上沒有這本書');
	return {
		title: a.title,
		date: formatDate(a.publishedAt),
		html: articleHtml(a.body),
		isDemo: a.isDemo,
		edit: locals.admin ? `/write/article-${a.id}` : null,
		accent: sceneColor('article', a)
	};
};

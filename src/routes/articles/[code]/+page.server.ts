import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { addressOf } from '#lib/server/address.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { formatDate, sceneColor } from '#lib/server/desk.ts';
import { articleHtml } from '#lib/server/markdown.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals }) => {
	const find = (by: 'code' | 'slug') => db.select().from(schema.articles).where(eq(schema.articles[by], params.code)).get();
	const a = find('code');
	if (!a) {
		const moved = find('slug');
		if (moved) redirect(308, addressOf('article', moved));
		error(404, '桌上沒有這本書');
	}
	return {
		title: a.title,
		summary: a.summary,
		date: formatDate(a.publishedAt),
		html: articleHtml(a.body),
		isDemo: a.isDemo,
		edit: locals.admin ? `/write/article-${a.id}` : null,
		accent: sceneColor('article', a)
	};
};

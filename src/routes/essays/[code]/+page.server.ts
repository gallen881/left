import { error, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { addressOf } from '#lib/server/address.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { formatDate, sceneColor } from '#lib/server/desk.ts';
import { articleHtml, essayTitle, plain } from '#lib/server/markdown.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals }) => {
	const { essays } = schema;
	const e = db.select().from(essays).where(eq(essays.code, params.code)).get();
	if (!e) {
		const moved = /^\d+$/.test(params.code) && db.select().from(essays).where(and(eq(essays.id, Number(params.code)), eq(essays.numbered, true))).get();
		if (moved) redirect(308, addressOf('essay', moved));
		error(404, '桌上沒有這張便利貼');
	}
	return {
		excerpt: essayTitle(e.body),
		summary: plain(e.body, 100),
		date: formatDate(e.publishedAt),
		html: articleHtml(e.body),
		isDemo: e.isDemo,
		edit: locals.admin ? `/write/essay-${e.id}` : null,
		paper: sceneColor('essay', e)
	};
};

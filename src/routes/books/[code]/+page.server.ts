import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { addressOf } from '#lib/server/address.ts';
import { requireAdmin } from '#lib/server/auth.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { chapters, coverColors, sceneColor } from '#lib/server/desk.ts';
import type { Actions, PageServerLoad } from './$types';

const find = (code: string) => db.select().from(schema.books).where(eq(schema.books.code, code)).get() ?? error(404, '桌上沒有這本書');

export const load: PageServerLoad = ({ params, locals, url }) => {
	const b = find(params.code);
	return {
		title: b.title,
		articles: chapters(b.id),
		cover: sceneColor('book', b) ?? coverColors().get(b.id) ?? null,
		/** The owner may change the title, right where it is written */
		mayEdit: !!locals.admin,
		editing: !!locals.admin && url.searchParams.has('edit')
	};
};

export const actions: Actions = {
	rename: async ({ params, request, locals }) => {
		requireAdmin(locals);
		const b = find(params.code);
		const title = String((await request.formData()).get('title') ?? '').replace(/\s+/g, ' ').trim();
		if (!title) return fail(400, { message: '書還沒有書名。' });
		db.update(schema.books).set({ title }).where(eq(schema.books.id, b.id)).run();
		redirect(303, addressOf('book', b));
	}
};

import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { addressOf } from '#lib/server/address.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { albumPhotos, formatDate, sceneColor } from '#lib/server/desk.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals }) => {
	const find = (by: 'code' | 'slug') => db.select().from(schema.albums).where(eq(schema.albums[by], params.code)).get();
	const a = find('code');
	if (!a) {
		const moved = find('slug');
		if (moved) redirect(308, addressOf('album', moved));
		error(404, '桌上沒有這本相簿');
	}
	return {
		title: a.title,
		description: a.description,
		date: formatDate(a.publishedAt),
		photos: albumPhotos(a.id),
		isDemo: a.isDemo,
		edit: locals.admin ? `/write/album-${a.id}` : null,
		accent: sceneColor('album', a)
	};
};

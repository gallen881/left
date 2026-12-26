import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { albumPhotos, formatDate, sceneColor } from '#lib/server/desk.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals }) => {
	const a = db.select().from(schema.albums).where(eq(schema.albums.slug, params.slug)).get();
	if (!a) error(404, '桌上沒有這本相簿');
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

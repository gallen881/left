import { error } from '@sveltejs/kit';
import { deskCard } from '#lib/server/site.ts';
import type { RequestHandler } from './$types';

/** The photo of the desk as the picture on the card of a link, until the owner picks another. The version is in the address so that chats fetch it again after a new photo. */
export const GET: RequestHandler = async () => {
	const picture = await deskCard();
	if (!picture) error(404, '還沒有照片');
	return new Response(new Uint8Array(picture), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' } });
};

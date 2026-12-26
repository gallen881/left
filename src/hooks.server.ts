import type { Handle } from '@sveltejs/kit/hooks';
import { currentAdmin } from '#lib/server/auth.ts';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.admin = currentAdmin(event.cookies);
	const response = await resolve(event);
	const { headers } = response;
	headers.set('x-content-type-options', 'nosniff'); // An uploaded file is never anything but the image it is sent as
	headers.set('x-frame-options', 'DENY'); // No other site can put the desk in a frame and borrow the owner's clicks
	headers.set('referrer-policy', 'same-origin'); // Links in notes do not tell other sites where the visitor came from
	// What the owner sees (links for editing, the tools) must not end up in a cache in between
	if (event.locals.admin && !headers.has('cache-control')) headers.set('cache-control', 'private, no-store');
	return response;
};

import type { Handle } from '@sveltejs/kit/hooks';
import { currentAdmin } from '#lib/server/auth.ts';

export const handle: Handle = ({ event, resolve }) => {
	event.locals.admin = currentAdmin(event.cookies);
	return resolve(event);
};

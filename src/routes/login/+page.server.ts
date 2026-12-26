import { fail, redirect } from '@sveltejs/kit';
import { endSession, unlock } from '#lib/server/auth.ts';
import type { Actions, PageServerLoad } from './$types';

// The usual way in is the locked drawer on the desk. This page is the spare door: for when there is no photo yet, or JavaScript is off.
export const load: PageServerLoad = ({ locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	return { open: !!locals.admin };
};

export const actions: Actions = {
	unlock: async ({ request, cookies, url, getClientAddress }) => {
		const password = String((await request.formData()).get('password') ?? '');
		const refused = await unlock({ password, address: getClientAddress(), cookies, url });
		if (refused) return fail(refused.status, { message: refused.message });
		redirect(303, '/login');
	},
	lock: ({ cookies, url }) => {
		endSession(cookies, url);
		redirect(303, '/login');
	}
};

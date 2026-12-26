import { json } from '@sveltejs/kit';
import { unlock } from '#lib/server/auth.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	const body = await request.json().catch(() => null);
	const refused = await unlock({ password: typeof body?.password === 'string' ? body.password : '', address: getClientAddress(), cookies, url });
	return refused ? json({ message: refused.message }, { status: refused.status }) : json({});
};

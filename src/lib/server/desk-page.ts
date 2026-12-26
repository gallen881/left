import type { ServerLoadEvent } from '@sveltejs/kit';
import { loadDesk } from './desk';

/** The home page and the board share the same data: one desk, two views. While the owner's drawer is open, the tools come along. */
export function deskPage({ locals, setHeaders }: Pick<ServerLoadEvent, 'locals' | 'setHeaders'>) {
	if (locals.admin) setHeaders({ 'cache-control': 'private, no-store' });
	return { desk: loadDesk(!!locals.admin) };
}

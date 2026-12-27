import { deskBackdrop } from '#lib/server/desk.ts';
import { readSite } from '#lib/server/site.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ url }) => {
	void url.pathname; // Ask again on every page: the light on the desk may follow the clock
	return { backdrop: deskBackdrop(), site: readSite() };
};

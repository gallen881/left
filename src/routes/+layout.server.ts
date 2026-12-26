import { deskBackdrop } from '#lib/server/desk.ts';
import { readSite } from '#lib/server/site.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({ backdrop: deskBackdrop(), site: readSite() });

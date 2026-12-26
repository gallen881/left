import { deskPage } from '#lib/server/desk-page.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => deskPage(event);

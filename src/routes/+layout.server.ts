import { deskBackdrop } from '#lib/server/desk.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({ backdrop: deskBackdrop() });

import type { Desk, DeskObject } from './types';

/** Phones held upright get their own photo of the desk. The first picture, before the browser takes over, is chosen by the same condition in the style of Desk.svelte. */
export const UPRIGHT = '(max-width: 720px) and (orientation: portrait)';

/** The desk as it is in the upright photo: the same things, in other places. */
export function standing(desk: Desk): Desk {
	const { tall, tools } = desk;
	if (!tall) return desk;
	const places = new Map([...tall.objects, ...(tall.tools?.objects ?? [])].map((p) => [p.id, p]));
	const there = (list: DeskObject[]) =>
		list.flatMap((o) => {
			const place = places.get(o.id);
			return place ? [{ ...o, ...place }] : [];
		});
	return {
		...desk,
		size: tall.size,
		frame: tall.frame,
		desk: tall.view,
		hit: tall.hit,
		objects: there(desk.objects),
		tools: tools && tall.tools ? { ...tools, ...tall.tools, objects: there(tools.objects), decor: there(tools.decor) } : null
	};
}

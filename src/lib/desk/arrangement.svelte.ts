import { absolute, addToDesk, putAt, putUnder, takeAway, type Camera, type Item } from './layout';
import { PIECE_NAMES } from './names';
import type { Thing, Tools } from './types';

/** The desk being arranged while the owner holds the tape. Saved only when the tape is pressed down. */
export class Arrangement {
	items = $state.raw<Item[]>([]);
	readonly #things: Thing[];
	readonly #before: string;

	constructor(tools: Tools) {
		this.items = tools.items;
		this.#things = tools.things;
		this.#before = this.#key(tools.items);
	}

	#key = (items: Item[]) => JSON.stringify(items.map(({ id, pos, on }) => [id, pos, on ?? null]));

	readonly changed = $derived.by(() => this.#key(this.items) !== this.#before);
	/** Where each thing really is on the desk */
	readonly where = $derived.by(() => absolute(this.items));
	/** Not on the desk; can be taken out of the drawer */
	readonly shelf = $derived.by(() => this.#things.filter((t) => !this.items.some((o) => o.id === t.object.id)));

	name(id: string): string {
		const t = this.thing(id);
		return !t ? '' : t.kind === 'decor' ? t.title : `${PIECE_NAMES[t.kind]}・${t.title}`;
	}

	thing = (id: string) => this.#things.find((t) => t.object.id === id);
	has = (id: string) => this.items.some((o) => o.id === id);

	move(id: string, x: number, y: number) {
		this.items = putAt(this.items, id, x, y);
	}

	/** The mouse is at (u, v) on the photo: where it would land if let go */
	aim(id: string, cam: Camera, u: number, v: number) {
		this.items = putUnder(this.items, id, cam, u, v);
	}

	putAway(id: string) {
		this.items = takeAway(this.items, id);
	}

	/** Take it out of the drawer: into a free spot if there is one, otherwise on top of something. */
	takeOut(t: Thing) {
		const item: Item = { ...t.object, on: undefined, pos: [0, 0] };
		this.items = addToDesk(this.items, item) ?? putAt([...this.items, item], item.id, 0, 20);
	}
}

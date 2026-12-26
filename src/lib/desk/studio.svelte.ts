import type { Setting } from './darkroom';
import { choiceOf, lightOf, type LightChoice } from './light';
import type { Look } from './looks';

/** The colours and light being tried while the owner holds the brush or the light bulb. Saved only when they press done. */
export class Studio {
	readonly tool: 'paint' | 'light';
	readonly #before: Setting;
	looks = $state.raw<Setting['looks']>({});
	choice = $state.raw<LightChoice>({ time: 'morning', blind: 0, lamp: 0, lampColor: '#ffffff' });

	constructor(tool: 'paint' | 'light', now: Setting) {
		this.tool = tool;
		this.#before = now;
		this.looks = now.looks;
		this.choice = choiceOf(now.light);
	}

	/** The surfaces that were changed, with their new looks */
	readonly painted = $derived.by(() => Object.fromEntries(Object.entries(this.looks).filter(([id, look]) => !this.#same(id, look))));
	readonly relit = $derived.by(() => JSON.stringify(this.choice) !== JSON.stringify(choiceOf(this.#before.light)));
	readonly changed = $derived.by(() => this.relit || Object.keys(this.painted).length > 0);
	/** The look to develop on screen */
	readonly setting = $derived.by((): Setting => ({ looks: this.looks, light: this.relit ? lightOf(this.choice) : this.#before.light }));

	#same = (id: string, look: Look) => look.color === this.#before.looks[id]?.color && look.material === this.#before.looks[id]?.material;

	paint(id: string, look: Partial<Look>) {
		this.looks = { ...this.looks, [id]: { ...this.looks[id], ...look } };
	}

	restore(id: string) {
		this.looks = { ...this.looks, [id]: this.#before.looks[id] };
	}

	/** What to save */
	get body() {
		return this.tool === 'paint' ? { looks: this.painted } : { light: this.choice };
	}
}

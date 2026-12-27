import type { Setting } from './darkroom';
import { choiceOf, lightAt, lightOf, timeIn, type Light, type LightChoice, type Time } from './light';
import type { Look } from './looks';

/** What makes one choice of light different from another. When it follows the clock, the time is only the one being looked at */
const gist = ({ time, ...rest }: LightChoice) => JSON.stringify({ ...rest, time: rest.clock ? null : time });

/** The colours and light being tried while the owner holds the brush or the light bulb. Saved only when they press done. */
export class Studio {
	readonly tool: 'paint' | 'light';
	readonly #before: Setting;
	/** The light on the desk when the tool was picked up */
	readonly #first: Light;
	looks = $state.raw<Setting['looks']>({});
	choice = $state.raw<LightChoice>({ time: 'morning', blind: 0, lamp: 0, lampColor: '#ffffff', clock: null });

	/** time: what time of day the photo shows, if it follows the clock */
	constructor(tool: 'paint' | 'light', now: Setting, time: Time | null) {
		this.tool = tool;
		this.#before = now;
		this.looks = now.looks;
		const choice = choiceOf(now.light);
		this.choice = choice.clock ? { ...choice, time: time ?? timeIn(choice.clock).time } : choice;
		this.#first = this.light;
	}

	/** The surfaces that were changed, with their new looks */
	readonly painted = $derived.by(() => Object.fromEntries(Object.entries(this.looks).filter(([id, look]) => !this.#same(id, look))));
	readonly #chosen = $derived.by(() => gist(this.choice) !== gist(choiceOf(this.#before.light)));
	readonly changed = $derived.by(() => this.#chosen || Object.keys(this.painted).length > 0);
	/** The light to develop on screen */
	readonly light = $derived.by((): Light => {
		if (this.choice.clock) return lightAt(lightOf(this.choice), this.choice.time);
		return this.#chosen ? lightOf(this.choice) : this.#before.light;
	});
	/** It is no longer the light the tool was picked up in */
	readonly relit = $derived.by(() => JSON.stringify(this.light) !== JSON.stringify(this.#first));
	/** The look to develop on screen */
	readonly setting = $derived.by((): Setting => ({ looks: this.looks, light: this.light }));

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

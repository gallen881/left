import type { Fit } from './geometry';

/**
 * Looking around a photo that is larger than the screen, as on a phone: a finger slides it with the browser's own scrolling.
 * This keeps track of which part is in view, because hit-testing and the push-in to the board need to know.
 */
export class Sweep {
	el = $state<HTMLElement>();
	x = $state(0);
	y = $state(0);
	#frame = 0;

	look = () => {
		this.x = this.el?.scrollLeft ?? 0;
		this.y = this.el?.scrollTop ?? 0;
	};

	/** Where the photo is on screen right now */
	seen = (f: Fit): Fit => ({ scale: f.scale, x: f.x - this.x, y: f.y - this.y });

	to(x: number, y: number) {
		this.stop();
		this.el?.scrollTo(x, y);
		this.look();
	}

	/** Slide so that this part of the screen comes into the middle */
	glide(dx: number, dy: number, quick: boolean) {
		this.stop();
		this.el?.scrollBy({ left: dx, top: dy, behavior: quick ? 'instant' : 'smooth' });
	}

	/** A small look to the side and back: there is more desk over there. A touch ends it at once. */
	peek(dx: number, dy: number) {
		const { el, x, y } = this;
		if (!el) return;
		const t0 = performance.now();
		const step = (now: number) => {
			const t = Math.min(1, (now - t0) / 1500);
			const out = Math.sin(Math.PI * (1 - (1 - t) ** 2.2)) ** 2;
			el.scrollTo(x + dx * out, y + dy * out);
			if (t < 1) this.#frame = requestAnimationFrame(step);
		};
		this.#frame = requestAnimationFrame(step);
	}

	stop = () => cancelAnimationFrame(this.#frame);

	/** Something is being carried to the edge of the screen: the photo slides along for this many seconds. Returns whether it moved. */
	edge(clientX: number, clientY: number, seconds: number): boolean {
		const { el } = this;
		if (!el) return false;
		const push = (at: number, size: number) => {
			const zone = Math.min(56, size / 6);
			return at < zone ? (at - zone) / zone : at > size - zone ? (at - size + zone) / zone : 0;
		};
		const [x, y] = [this.x, this.y];
		const far = 620 * seconds;
		el.scrollBy({ left: far * push(clientX, el.clientWidth), top: far * push(clientY, el.clientHeight), behavior: 'instant' });
		this.look();
		return x !== this.x || y !== this.y;
	}
}

/** A finger that has picked something up moves that, not the photo. The browser only lets a listener that is not passive say so. */
export const keepsStill = (holding: () => boolean) => (el: HTMLElement) => {
	const stay = (e: TouchEvent) => holding() && e.cancelable && e.preventDefault();
	el.addEventListener('touchmove', stay, { passive: false });
	return () => el.removeEventListener('touchmove', stay);
};

/** Calls back on every frame, with the seconds since the last one, until it is told to stop */
export function everyFrame(run: (seconds: number) => void): () => void {
	let last = performance.now();
	let id = requestAnimationFrame(function next(now) {
		run(Math.min(0.1, Math.max(0, now - last) / 1000));
		last = now;
		id = requestAnimationFrame(next);
	});
	return () => cancelAnimationFrame(id);
}

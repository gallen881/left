/**
 * Limits how often one source may do something within a period. Kept in memory only, never in the database, and reset by a restart.
 */
export class RateLimit {
	#hits = new Map<string, { count: number; resetAt: number }>();
	#max: number;
	#windowMs: number;
	#pruneAt = 1000;

	constructor(max: number, windowMs: number) {
		this.#max = max;
		this.#windowMs = windowMs;
	}

	/** Counts one. Returns 0 while within the limit, otherwise how many milliseconds to wait. */
	take(key: string, now = Date.now()): number {
		const hit = this.#hits.get(key);
		if (!hit || hit.resetAt <= now) {
			if (this.#hits.size >= this.#pruneAt) this.#prune(now);
			this.#hits.set(key, { count: 1, resetAt: now + this.#windowMs });
			return 0;
		}
		if (hit.count >= this.#max) return hit.resetAt - now;
		hit.count++;
		return 0;
	}

	/** Takes one back: what was counted did not happen after all. */
	giveBack(key: string) {
		const hit = this.#hits.get(key);
		if (hit) hit.count--;
	}

	clear(key: string) {
		this.#hits.delete(key);
	}

	#prune(now: number) {
		for (const [key, hit] of this.#hits) if (hit.resetAt <= now) this.#hits.delete(key);
		this.#pruneAt = Math.max(1000, this.#hits.size * 2); // Not again for every new source while there are many of them
	}
}

/** Counts one with every limit, or with none of them when one refuses. Returns how many milliseconds to wait. */
export function takeAll(limits: [RateLimit, string][], now = Date.now()): number {
	for (const [i, [limit, key]] of limits.entries()) {
		const wait = limit.take(key, now);
		if (!wait) continue;
		for (const [earlier, k] of limits.slice(0, i)) earlier.giveBack(k);
		return wait;
	}
	return 0;
}

/**
 * Turns an IP into the key used for counting. IPv6 users usually get a whole /64 and can change address at any time, so only the first four groups count.
 * With groups = 3 it is the /48 around it, which one customer can also have to themselves.
 */
export function addressKey(ip: string, groups = 4): string {
	const v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i);
	if (v4) return v4[1];
	if (!ip.includes(':')) return ip;
	const [head, tail] = ip.split('%')[0].split('::');
	const before = head ? head.split(':') : [];
	const after = tail ? tail.split(':') : [];
	const zeros = Array(Math.max(0, 8 - before.length - after.length)).fill('0');
	return [...before, ...zeros, ...after]
		.slice(0, groups)
		.map((group) => group.toLowerCase().replace(/^0+(?=.)/, ''))
		.join(':');
}

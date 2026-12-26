/** What this browser keeps for the next visit. A browser told to store nothing throws at every one of these: then it is simply not remembered. */
export const local = {
	get(key: string): string | null {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	},
	set(key: string, value: string) {
		try {
			localStorage.setItem(key, value);
		} catch {}
	},
	remove(key: string) {
		try {
			localStorage.removeItem(key);
		} catch {}
	}
};

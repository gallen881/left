import { on } from 'svelte/events';

/**
 * Runs when the image has loaded. With onload={…} Svelte writes a small script into the delivered page,
 * and the browser refuses every script that stands in the page itself (see csp in vite.config.ts).
 */
export const loaded = (run: () => void) => (img: HTMLImageElement) => on(img, 'load', run);

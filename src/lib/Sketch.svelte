<script lang="ts" module>
	/** Small pencil-drawn icons, in the same pencil as the "back to the desk" arrow */
	const LINES = {
		// An arrow bending back: put it back the way it was; mirrored, it means take it out again
		undo: ['M4.2 9.6 C8.6 5.4 19.6 6.2 19.8 12.8 C19.9 17.2 15.2 18.8 9.4 18.2', 'M8.8 4.6 L3.8 9.8 L9.6 13.4'],
		redo: ['M19.8 9.6 C15.4 5.4 4.4 6.2 4.2 12.8 C4.1 17.2 8.8 18.8 14.6 18.2', 'M15.2 4.6 L20.2 9.8 L14.4 13.4'],
		tick: ['M4.6 12.8 C6.6 14.4 8.2 16.4 9.6 18.6 C12 12.8 15.4 8.4 20 5.2'],
		// Glasses: see it through the reader's eyes; pencil: keep writing
		glasses: ['M2.6 14.4 C2.6 11 9.6 10.8 9.8 14.4 C9.9 18.6 2.8 18.8 2.6 14.4 Z', 'M14.2 14.4 C14.4 10.8 21.4 11 21.4 14.4 C21.2 18.8 14.1 18.6 14.2 14.4 Z', 'M9.8 13.6 C11 12.4 13 12.4 14.2 13.6', 'M2.8 13 C3 9.4 4 7 6 6.4', 'M21.2 13 C21 9.4 20 7 18 6.4'],
		pencil: ['M4.4 19.8 L5.8 15 L16.4 4.6 C17.6 3.6 20.6 6.4 19.4 7.8 L9 18.2 Z', 'M5.8 15 C7.2 15.2 8.8 16.6 9 18.2', 'M14.6 6.6 L17.6 9.6'],
		camera: ['M3.4 8 C3.4 7.2 4 6.8 4.8 6.8 L7.6 6.8 L9 4.6 L15 4.6 L16.4 6.8 L19.2 6.8 C20.2 6.8 20.6 7.4 20.6 8.2 L20.4 17.8 C20.4 18.8 19.8 19.2 19 19.2 L5 19.2 C4 19.2 3.6 18.6 3.6 17.8 Z', 'M12 9.2 C17.2 9.2 17.2 16.4 12 16.4 C6.8 16.4 6.8 9.2 12 9.2 Z'],
		cross: ['M5.6 5.4 C9.8 9 14.2 13.8 18.8 18.8', 'M18.4 5.2 C14.4 9.2 9.6 14.2 5.2 18.6'],
		// A sheet torn halfway
		tear: ['M4.6 5.2 L10.6 4.6 L12 7.4 L10.6 9.8 L12.8 12.2', 'M14.4 4.4 L19.6 4 L19.8 19.6 L4.4 20 L4.6 5.2', 'M14.4 4.4 L15.2 7 L13.6 9.4 L12.8 12.2'],
		pin: ['M9 3.8 L15.2 3.8 L14.4 9.6 C16.8 10.6 17.8 12 17.8 14 L6.2 14 C6.2 12 7.4 10.6 9.8 9.6 Z', 'M12 14.2 L12.1 20.6'],
		key: ['M8 8 C12.2 8 12.4 15.6 8 15.8 C3.4 15.8 3.4 8 8 8 Z', 'M11.2 12 C14.4 11.6 17.4 12.2 21 11.8', 'M17.2 12 L17.4 15.4', 'M20.4 11.9 L20.5 14.4']
	};
	export type SketchName = keyof typeof LINES;
</script>

<script lang="ts">
	let { name }: { name: SketchName } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true">
	{#each LINES[name] as d}<path {d} />{/each}
</svg>

<style>
	svg {
		display: block;
		width: 1.6em;
		height: 1.6em;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>

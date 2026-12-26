<script lang="ts">
	// The brush: which material and colour the chosen surface gets. The samples are the buttons, and a choice shows at once.
	import Sketch from '../Sketch.svelte';
	import { kindsOf, MATERIAL_NAMES, PALETTE, type Material } from './looks';
	import Sheet from './Sheet.svelte';
	import type { Studio } from './studio.svelte';
	import Swatch from './Swatch.svelte';

	let { studio, surface, title, kind, side, onclose }: { studio: Studio; surface: string; title: string; /** A book, an album or a sticky note */ kind?: string; side: 'left' | 'right'; onclose: () => void } = $props();

	let sheet = $state<HTMLElement>();
	const look = $derived(studio.looks[surface]);
	const kinds = $derived(kindsOf(surface, kind));
	const colors = $derived(PALETTE[look.material]);
	const own = $derived(!colors.includes(look.color));

	// Going back to a material used before brings back the colour it had last
	const last: Record<string, string> = {};
	function choose(material: Material) {
		last[surface + look.material] = look.color;
		studio.paint(surface, { material, color: colorIn(material) });
	}
	const colorIn = (material: Material) => (material === look.material ? look.color : (last[surface + material] ?? nearest(material)));
	/** For a material not chosen before, start with the colour closest to the current one */
	function nearest(material: Material) {
		const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
		const far = (hex: string) => rgb(hex).reduce((sum, v, i) => sum + (v - rgb(look.color)[i]) ** 2, 0);
		return PALETTE[material].reduce((a, b) => (far(b) < far(a) ? b : a));
	}

	$effect(() => {
		surface;
		sheet?.focus({ preventScroll: true });
	});
</script>

<Sheet bind:element={sheet} {side} accent={look.color} labelledby="paint-title" onpushed={onclose}>
	<div class="head">
		<h2 id="paint-title">{title}</h2>
		{#if studio.painted[surface]}
			<button class="icon named" type="button" aria-label="{title}換回原來的樣子" data-name="原來的樣子" onclick={() => studio.restore(surface)}><Sketch name="undo" /></button>
		{/if}
	</div>

	{#if kinds.length > 1}
		<fieldset class="kinds">
			<legend class="visually-hidden">材質</legend>
			{#each kinds as material (material)}
				<label>
					<input class="visually-hidden" type="radio" name="material" value={material} checked={look.material === material} onchange={() => choose(material)} />
					<Swatch {material} color={colorIn(material)} />
					<span>{MATERIAL_NAMES[material]}</span>
				</label>
			{/each}
		</fieldset>
	{/if}

	<fieldset class="colors">
		<legend class="visually-hidden">顏色</legend>
		{#each colors as color, i (i)}
			<label>
				<input class="visually-hidden" type="radio" name="paint" value={color} aria-label="{MATERIAL_NAMES[look.material]}，第 {i + 1} 種顏色 {color}" checked={look.color === color} onchange={() => studio.paint(surface, { color })} />
				<Swatch material={look.material} {color} />
			</label>
		{/each}
		<!-- The palette: mix your own when the samples do not have the colour -->
		<label class={['mix named', { own }]} data-name="自己調">
			<input type="color" aria-label="自己調一個顏色" value={look.color} oninput={(e) => studio.paint(surface, { color: e.currentTarget.value })} />
			<svg viewBox="0 0 64 48" aria-hidden="true">
				<path class="board" fill-rule="evenodd" d="M33 4 C50 3.4 61 13 60 25 C59 37 47 44.6 32 44 C24 43.6 26 37 21 36 C13 35 4 36 4.4 25 C5 13 17 4.6 33 4 Z M19 28.4 C22.4 28.4 22.4 22.8 19 22.8 C15.4 22.8 15.4 28.4 19 28.4 Z" />
				<circle cx="26" cy="13.6" r="4" fill="#c25b45" />
				<circle cx="38.4" cy="12" r="4" fill="#e0b34f" />
				<circle cx="49" cy="18.6" r="4" fill="#6f9a72" />
				<circle cx="50" cy="30" r="4" fill="#4b7ba3" />
				<path class="mixed" fill={look.color} d="M30 26 C35 22 42 25 41 31 C40 37 32 39 29.6 34.6 C27.6 31.4 27.4 28.4 30 26 Z" />
			</svg>
		</label>
	</fieldset>

	<button class="pencil-button quiet" type="button" onclick={onclose}>收起來</button>
</Sheet>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 3rem;
		margin-bottom: 0.9rem;
	}
	h2 {
		margin: 0;
		font-size: var(--step-2);
		font-weight: 400;
		line-height: 1.35;
		text-wrap: balance;
	}
	.icon {
		padding: 0.5rem;
		border: 0;
		background: none;
		cursor: pointer;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	label {
		position: relative;
		display: block;
		cursor: pointer;
		transition: translate 220ms var(--ease-out);
	}
	label:hover {
		translate: 0 -2px;
	}
	/* Materials: three large samples; the chosen one lifts, with a pencil line below, and the others are a little paler */
	.kinds {
		display: flex;
		gap: 1.3rem;
		margin-bottom: 1.7rem;
	}
	.kinds label {
		width: 84px;
		padding-bottom: 0.55rem;
		text-align: center;
	}
	.kinds span {
		display: block;
		margin-top: 0.3rem;
		font-size: var(--step--1);
		line-height: 1.6;
	}
	.kinds :global(svg) {
		transition: opacity 200ms ease;
	}
	.kinds label:not(:has(:checked), :hover) :global(svg) {
		opacity: 0.6;
	}
	.kinds label:has(:checked) {
		translate: 0 -4px;
	}
	label:has(:checked)::after {
		content: '';
		position: absolute;
		inset: auto 4% -2px;
		height: 7px;
		background: var(--stroke) 50% / 100% 100% no-repeat;
	}
	.colors {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(52px, 1fr));
		gap: 1.15rem 0.95rem;
		margin-bottom: 1.4rem;
	}
	.colors label:has(:checked) {
		translate: 0 -5px;
	}
	.colors label:has(:checked)::after {
		bottom: -11px;
	}
	label:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 5px;
		border-radius: 2px;
	}
	.mix input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}
	.mix svg {
		display: block;
		width: 100%;
		filter: drop-shadow(1px 2px 1.5px rgb(45 32 20 / 0.32));
	}
	.mix.own {
		translate: 0 -5px;
	}
	.mix.own::before {
		content: '';
		position: absolute;
		inset: auto 4% -11px;
		height: 7px;
		background: var(--stroke) 50% / 100% 100% no-repeat;
	}
	.board {
		fill: #d9b88f;
		stroke: #7a5c3d;
		stroke-width: 0.9;
	}
	.mixed {
		stroke: rgb(45 32 20 / 0.3);
		stroke-width: 0.8;
	}
	.quiet {
		display: flex;
		margin-left: auto;
	}
</style>

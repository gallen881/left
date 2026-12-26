<script lang="ts">
	// A small desk: things lie on top, or are kept in the drawer on the right.
	import Miniature from './Miniature.svelte';
	let { where, kind, color }: { where: 'desk' | 'drawer'; kind: 'book' | 'sticky' | 'album'; color: string } = $props();
</script>

<span class={['desk', where]} aria-hidden="true">
	<span class="thing"><Miniature {kind} {color} /></span>
	<svg viewBox="0 0 140 84">
		<path class="leg" d="M14 30 H23 L22 82 H16 Z M117 30 H126 L124 82 H118 Z" />
		<path class="front" d="M23 30 H66 V44 H23 Z" />
		{#if where === 'drawer'}
			<path class="inside" d="M74 30 H117 L122 42 H69 Z" />
			<path class="front" d="M69 42 H122 V58 H69 Z" />
			<circle class="knob" cx="95.5" cy="50" r="2.4" />
		{:else}
			<path class="front" d="M74 30 H117 V44 H74 Z" />
			<circle class="knob" cx="95.5" cy="37" r="2.2" />
		{/if}
		<circle class="knob" cx="44.5" cy="37" r="2.2" />
		<path class="top" d="M18 12 H122 L134 26 H6 Z" />
		<path class="edge" d="M6 26 H134 V31 H6 Z" />
	</svg>
</span>

<style>
	.desk {
		position: relative;
		display: block;
		width: 100%;
	}
	svg {
		display: block;
		width: 100%;
	}
	.thing {
		position: absolute;
		z-index: 1;
		left: 34%;
		top: -10%;
		width: 34%;
	}
	/* Kept in the drawer: the lower half is hidden by the drawer front */
	.drawer .thing {
		left: 56%;
		top: 26%;
		width: 26%;
		clip-path: inset(-20% -20% 38% -20%);
	}
	.top {
		fill: #d9b88f;
	}
	.edge,
	.leg {
		fill: #bd9668;
	}
	.front {
		fill: #cfae86;
		stroke: rgb(45 32 20 / 0.28);
		stroke-width: 0.8;
	}
	.inside {
		fill: #7a5c3d;
	}
	.knob {
		fill: #94692c;
	}
</style>

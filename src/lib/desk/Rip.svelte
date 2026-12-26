<script lang="ts">
	// The tear in a half-torn sheet: from the top edge down; up means from the bottom edge upwards (a long sheet held at the bottom).
	let { up = false }: { up?: boolean } = $props();
</script>

<svg class={{ up }} viewBox="0 0 40 100" preserveAspectRatio="none" aria-hidden="true">
	<path class="gap" d="M8 -2 L31 -2 L27 9 L31 20 L25 32 L28 44 L22 57 L24 72 L19 98 L17 74 L19 59 L13 46 L17 34 L10 21 L14 10 Z" />
	<path class="fibre" d="M31 -2 L27 9 L31 20 L25 32 L28 44 L22 57 L24 72 L19 98 L17 74 L19 59 L13 46 L17 34 L10 21 L14 10 L8 -2" />
</svg>

<style>
	svg {
		position: absolute;
		top: 0;
		left: calc(64% - 20px);
		width: 40px;
		height: 56%;
		overflow: visible;
		pointer-events: none;
		animation: rip 260ms var(--ease-out) both;
	}
	.up {
		top: auto;
		bottom: 0;
		left: calc(var(--rip-at) - 20px);
		height: min(56%, 19rem);
		scale: 1 -1;
	}
	@keyframes rip {
		from {
			clip-path: inset(0 0 100% 0);
		}
		to {
			clip-path: inset(0 -4px 0 -4px);
		}
	}
	.gap {
		fill: #d9d2c6;
	}
	.fibre {
		fill: none;
		stroke: #fffdf8;
		stroke-width: 2.4;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
		filter: drop-shadow(1px 1px 1px rgb(45 32 20 / 0.35));
	}
</style>

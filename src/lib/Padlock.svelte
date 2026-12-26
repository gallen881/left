<script lang="ts">
	// The brass padlock on the drawer. It shakes when the password is wrong, and the shackle springs up when it opens.
	let { open = false, shaking = false, onshaken }: { open?: boolean; shaking?: boolean; onshaken?: () => void } = $props();
	const id = $props.id();
</script>

<svg class={{ open, shaking }} viewBox="0 0 120 132" aria-hidden="true" onanimationend={onshaken}>
	<defs>
		<linearGradient id="{id}-brass" x1="0" y1="0" x2="1" y2="1">
			<stop offset="0" stop-color="#e2bd78" />
			<stop offset="0.45" stop-color="#c79a4b" />
			<stop offset="1" stop-color="#94692c" />
		</linearGradient>
		<linearGradient id="{id}-steel" x1="0" y1="0" x2="1" y2="0">
			<stop offset="0" stop-color="#d9d6cf" />
			<stop offset="0.5" stop-color="#a19c93" />
			<stop offset="1" stop-color="#77726a" />
		</linearGradient>
	</defs>
	<path class="shackle" d="M35 66 V42 C35 8 85 8 85 42 V66" stroke="url(#{id}-steel)" />
	<rect x="18" y="58" width="84" height="66" rx="7" fill="url(#{id}-brass)" />
	<path d="M24 64 H96" stroke="#f6e0ae" stroke-width="2" stroke-linecap="round" opacity="0.7" />
	<path class="keyhole" d="M60 78 A8.5 8.5 0 0 1 65.4 93 L68 108 H52 L54.6 93 A8.5 8.5 0 0 1 60 78 Z" />
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		overflow: visible;
		filter: drop-shadow(2px 6px 6px rgb(45 32 20 / 0.32));
		transform-origin: 50% 8%;
	}
	.shackle {
		fill: none;
		stroke-width: 11;
		stroke-linecap: butt;
		transform-origin: 85px 66px;
		transition: transform 240ms var(--ease-out);
	}
	.open .shackle {
		transform: translateY(-15px) rotate(16deg);
	}
	.keyhole {
		fill: #2a2119;
	}
	/* A hanging lock that was tugged and did not open */
	.shaking {
		animation: rattle 460ms ease-out;
	}
	@keyframes rattle {
		15% {
			transform: rotate(7deg);
		}
		35% {
			transform: rotate(-6deg);
		}
		55% {
			transform: rotate(4deg);
		}
		75% {
			transform: rotate(-2deg);
		}
	}
</style>

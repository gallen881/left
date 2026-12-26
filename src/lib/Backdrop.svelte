<script lang="ts">
	// The desk behind the reading pages: the same photo, already shrunk and blurred at render time, so only light and colour remain once enlarged.
	// It is fixed behind the window and does not move while a long article scrolls, as if the paper always lay on the same desk.
	let { src }: { src: string | null } = $props();
</script>

{#if src}
	<div class="backdrop" aria-hidden="true">
		<img {src} alt="" decoding="async" />
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: -1;
		overflow: hidden;
		background: var(--wall);
	}
	img {
		position: absolute;
		inset: -3%;
		width: 106%;
		height: 106%;
		object-fit: cover;
		object-position: 50% 55%;
		opacity: 0;
		animation: settle 500ms ease 60ms forwards;
	}
	/* A thin layer of wall colour pushes the background back and makes the paper in front clearer */
	.backdrop::after {
		content: '';
		position: absolute;
		inset: 0;
		background: color-mix(in srgb, var(--wall) 28%, transparent);
	}
	@keyframes settle {
		to {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		img {
			animation: none;
			opacity: 1;
		}
	}
</style>

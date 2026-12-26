<script lang="ts">
	// The progress of a new photo: an instant photo that develops slowly. An empty film when nothing was taken or it failed; press to take one.
	import Sketch from '../Sketch.svelte';
	import type { PhotoStatus } from './types';

	let { photo, src, arrived, onretake }: { photo: PhotoStatus; src: string; arrived: boolean; onretake: () => void } = $props();

	const p = $derived(arrived ? 1 : (photo.progress ?? 0));
	const waiting = $derived(!arrived && (photo.state === 'stale' || photo.state === 'failed'));
	const label = $derived(
		arrived
			? '新照片拍好了'
			: { fresh: '', stale: '桌面改過了，重新拍照', failed: '上次沒有拍成，重新拍照', shooting: `正在重新拍照，大約還要 ${photo.minutes} 分鐘` }[photo.state]
	);
</script>

{#snippet film()}
	<span class="film">
		<!-- Developing: a blurred shadow emerges from the milky white, then slowly clears up; fully sharp only when the photo is done -->
		<img {src} alt="" style:opacity={waiting ? 0 : 0.08 + 0.92 * p} style:filter={arrived ? 'none' : `blur(${(6 - 4 * p).toFixed(1)}px) saturate(${(0.15 + 0.6 * p).toFixed(2)}) contrast(${(0.6 + 0.3 * p).toFixed(2)})`} />
		{#if waiting}<Sketch name="camera" />{/if}
	</span>
	{#if photo.state === 'failed' && !arrived}<span class="why" aria-hidden="true">沒拍成</span>{/if}
{/snippet}

{#if waiting}
	<button class={['print named', photo.state]} type="button" aria-label={label} data-name="重新拍照" onclick={onretake}>{@render film()}</button>
{:else}
	<div class={['print named', { arrived }]} role="img" aria-label={label} data-name={arrived ? undefined : `約 ${photo.minutes} 分`}>{@render film()}</div>
{/if}

<style>
	.print {
		position: relative;
		display: block;
		width: 124px;
		padding: 8px 8px 26px;
		border: 0;
		background: #fffdf9;
		box-shadow: var(--shadow-paper);
		transform: rotate(-2.5deg);
		animation: eject 520ms var(--ease-out) both;
	}
	/* Comes out of the camera */
	@keyframes eject {
		from {
			opacity: 0;
			translate: 0 -40px;
		}
	}
	button.print {
		cursor: pointer;
		transition: transform 220ms var(--ease-out);
	}
	button.print:hover {
		transform: rotate(-2.5deg) translateY(-2px);
	}
	.film {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		overflow: hidden;
		background: linear-gradient(160deg, #d8d2c2, #bfb8a6);
		box-shadow: inset 0 0 0 1px rgb(45 32 20 / 0.12);
		font-size: 1.5rem;
	}
	/* Light-struck film */
	.failed .film {
		background: linear-gradient(115deg, #6f665b 20%, #c9b59a 46%, #e9dcc4 54%, #6f665b 80%);
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 78%;
		transition:
			opacity 3s ease,
			filter 3s ease;
	}
	.arrived img {
		transition-duration: 1.6s;
	}
	.why {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 1px;
		font-size: var(--step--1);
		text-align: center;
	}
</style>

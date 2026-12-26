<script lang="ts">
	// The brush and the light bulb: a freshly developed print laid over the photo. With the brush in hand, clicking a place changes that place.
	import { onMount } from 'svelte';
	import { Darkroom } from './darkroom';
	import { PLACES } from './looks';
	import type { Studio } from './studio.svelte';
	import type { Desk, Tools } from './types';

	let {
		desk,
		tools,
		studio,
		toPhoto,
		name,
		picked = $bindable(null),
		hint = $bindable(null),
		paper = $bindable(null),
		onpick,
		onfail
	}: {
		desk: Desk;
		tools: Tools;
		studio: Studio;
		toPhoto: (clientX: number, clientY: number) => [number, number];
		/** The titles of books and albums */
		name: (id: string) => string;
		/** The surface being changed */
		picked?: string | null;
		hint?: { text: string; x: number; y: number } | null;
		/** The colour of the notes under the new light */
		paper?: string | null;
		/** x: where in the photo the click was, so the tracing paper goes on the other side */
		onpick: (id: string, x: number) => void;
		onfail: () => void;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let room = $state.raw<Darkroom | null>(null);
	let hovered = $state<{ id: string; x: number; y: number } | null>(null);
	let focused = $state<string | null>(null);
	/** A newly chosen surface lights up briefly and fades, so its colour can be seen clearly */
	let flash = $state<string | null>(null);

	// Opened only once: page data changing while a tool is in hand (a save, an expired login) does not reopen it
	// svelte-ignore state_referenced_locally
	const { proof, was } = tools.studio!;
	onMount(() => {
		let gone = false, opened: Darkroom | null = null;
		Darkroom.open(canvas!, desk.base, proof, [{ src: desk.desk.webp, at: [0, 0] }, { src: tools.webp, at: [tools.box[0], tools.box[1]] }], was).then(
			(r) => {
				if (gone) return r.close();
				room = opened = r;
			},
			(e) => {
				console.error(e);
				if (!gone) onfail();
			}
		);
		return () => {
			gone = true;
			opened?.close();
		};
	});

	$effect(() => {
		room?.set(studio.setting);
		paper = room?.paper(studio.setting) ?? null;
	});
	$effect(() => {
		flash = picked;
		const timer = setTimeout(() => (flash = null), 700);
		return () => clearTimeout(timer);
	});
	const lit = $derived(hovered?.id ?? focused ?? flash);
	$effect(() => room?.point(lit));

	const surfaces = $derived(proof.surfaces.filter((id) => studio.looks[id]));
	const nameOf = (id: string) => PLACES[id]?.name ?? name(id);
	$effect(() => {
		const id = hovered?.id;
		const thing = desk.objects.find((o) => o.id === id);
		hint = !hovered || !id ? null : thing ? { text: nameOf(id), x: (thing.bbox[0] + thing.bbox[2]) / 2, y: thing.bbox[1] } : { text: nameOf(id), x: hovered.x, y: hovered.y - 14 };
	});

	function at(e: MouseEvent) {
		const [x, y] = toPhoto(e.clientX, e.clientY);
		const id = room?.surfaceAt(x, y) ?? null;
		return id && studio.looks[id] ? { id, x, y } : null;
	}
</script>

<canvas class={{ ready: room }} bind:this={canvas} width={desk.size[0]} height={desk.size[1]} aria-hidden="true"></canvas>

{#if studio.tool === 'paint'}
	<!-- The mouse clicks on the photo itself; the keyboard uses the list below -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="reach"
		onpointermove={(e) => (hovered = e.pointerType === 'touch' ? null : at(e))}
		onpointerleave={() => (hovered = null)}
		onclick={(e) => {
			const spot = at(e);
			if (spot) onpick(spot.id, spot.x);
		}}
	></div>
	<ul class="visually-hidden" aria-label="可以換顏色和材質的東西">
		{#each surfaces as id (id)}
			<li><button type="button" data-surface={id} aria-expanded={picked === id} onfocus={() => (focused = id)} onblur={() => (focused = null)} onclick={() => onpick(id, 0)}>{nameOf(id)}</button></li>
		{/each}
	</ul>
{/if}

<style>
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		pointer-events: none;
	}
	/* Identical to the photo when it takes over, so no fade-in is needed */
	canvas.ready {
		opacity: 1;
	}
	.reach {
		position: absolute;
		inset: 0;
		/* The cursor is a brush dipped in paint */
		cursor:
			url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Cg stroke='%2334302c' stroke-width='1.4' stroke-linejoin='round'%3E%3Cpath d='M16 13.4 L26.4 2.8 C28 1.6 30.4 4 29.2 5.6 L18.6 16 Z' fill='%23c9824a'/%3E%3Cpath d='M11 14.4 L17.6 21 L20.4 17.6 L14.4 11.6 Z' fill='%23d9d6cf'/%3E%3Cpath d='M11 14.4 L17.6 21 C14 24.6 9 27.4 2 30 C4.6 23 7.4 18 11 14.4 Z' fill='%23fbfaf7'/%3E%3C/g%3E%3Cpath d='M2 30 C3.4 26.2 5 22.8 6.8 20 L12 25.2 C9 27 5.8 28.6 2 30 Z' fill='%2334302c'/%3E%3C/svg%3E") 2 30,
			pointer;
	}
</style>

<script lang="ts">
	// The owner's envelope: photos sent by visitors. After a look, put them up or tear them up.
	import Sketch from '../Sketch.svelte';
	import BigNote from './BigNote.svelte';
	import TearButton from './TearButton.svelte';
	import type { WaitingPhoto } from './types';

	let {
		photos,
		onputup,
		onremove,
		ontorn
	}: {
		photos: WaitingPhoto[];
		onputup: (id: number) => Promise<void>;
		onremove: (id: number) => Promise<boolean>;
		ontorn: () => void;
	} = $props();

	let tears = $state<Record<number, 'whole' | 'half' | 'torn'>>({});
	let pending = $state(false);
</script>

{#if photos.length}
	<ul>
		{#each photos as p (p.id)}
			{const what = $derived(`${p.authorName}的相片${p.caption ? `「${p.caption}」` : ''}`)}
			<li>
				<BigNote kind="image" color="#fffdf9" pin={false} tear={tears[p.id] ?? 'whole'}>
					<img src={p.src} alt={p.caption || `${p.authorName}寄來的相片`} width={p.width} height={p.height} />
					{#if p.caption}<p class="caption article-hand">{p.caption}</p>{/if}
					<p class="by article-hand">— {p.authorName}</p>
				</BigNote>
				<div class="actions">
					{#if tears[p.id] === 'half'}
						<button class="pencil-button" type="button" onclick={() => (tears[p.id] = 'whole')}>不撕了</button>
					{:else}
						<button
							class="pencil-button confirm"
							type="button"
							aria-label="把{what}貼出去"
							disabled={pending || tears[p.id] === 'torn'}
							onclick={async () => {
								pending = true;
								await onputup(p.id);
								pending = false;
							}}><Sketch name="pin" /> 貼出去</button
						>
					{/if}
					<span class={['tear', { confirm: tears[p.id] === 'half' }]}>
						<TearButton bind:tear={() => tears[p.id] ?? 'whole', (v) => (tears[p.id] = v)} {what} onremove={() => onremove(p.id)} {ontorn} />
					</span>
				</div>
			</li>
		{/each}
	</ul>
{:else}
	<!-- The empty envelope -->
	<svg viewBox="0 0 160 110" role="img" aria-label="信封是空的">
		<path d="M14 42 L80 6 L146 42 V102 H14 Z" fill="#a98655" />
		<path d="M20 44 H140 V60 H20 Z" fill="#7a5c3d" />
		<path d="M14 42 L80 78 L146 42 V102 H14 Z" fill="#cfa973" />
		<path d="M14 102 L66 70 M146 102 L94 70" fill="none" stroke="#a98655" stroke-width="1.6" />
	</svg>
{/if}

<style>
	ul {
		margin: 0.4rem 0 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		margin-top: 2rem;
	}
	img {
		display: block;
		width: 100%;
		height: auto;
		max-height: 46vh;
		object-fit: contain;
		background: rgb(45 32 20 / 0.06);
	}
	.caption,
	.by {
		margin: 0.4rem 0 0;
		line-height: 1.6;
	}
	.by {
		color: var(--graphite-soft);
	}
	.tear {
		display: flex;
		align-items: center;
		gap: 0.4rem 1rem;
	}
	/* Not torn yet: turning the photo down is at the left, putting it up at the right */
	.tear:not(.confirm) {
		order: -1;
		margin-left: -0.5rem;
	}
	.actions :global(.pencil-button svg) {
		width: 1.25em;
		height: 1.25em;
	}
	svg[role='img'] {
		display: block;
		width: 62%;
		margin: 1.2rem auto 1.8rem;
		filter: drop-shadow(2px 5px 5px rgb(45 32 20 / 0.3));
	}
</style>

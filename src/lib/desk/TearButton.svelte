<script lang="ts">
	// Tearing up: the first press tears halfway, the second tears it all. It cannot be undone, hence two presses.
	import Sketch from '../Sketch.svelte';

	let {
		tear = $bindable(),
		what,
		cost = '撕了就拿不回來',
		onremove,
		ontorn
	}: {
		tear: 'whole' | 'half' | 'torn';
		/** For screen readers: which one is torn up */
		what: string;
		/** What happens once it is torn */
		cost?: string;
		onremove: () => Promise<boolean>;
		ontorn: () => void;
	} = $props();

	let halfAt = 0;
	let pending = $state(false);

	async function pull() {
		if (tear === 'whole') {
			tear = 'half';
			halfAt = Date.now();
			return;
		}
		if (pending || Date.now() - halfAt < 400) return; // An accidental double click does not count
		pending = true;
		const gone = await onremove();
		pending = false;
		if (!gone) return void (tear = 'whole');
		tear = 'torn';
		setTimeout(ontorn, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 460);
	}
</script>

{#if tear === 'whole'}
	<button class="icon named" type="button" aria-label="撕掉{what}" data-name="撕掉" onclick={pull}><Sketch name="tear" /></button>
{:else}
	<span class="gone">{cost}</span>
	<!-- svelte-ignore a11y_autofocus -->
	<button class="pencil-button" type="button" aria-label="把{what}整張撕掉，{cost}" aria-busy={pending} disabled={tear === 'torn'} autofocus onclick={pull}>整張撕掉</button>
{/if}

<style>
	.icon {
		padding: 0.5rem;
		border: 0;
		background: none;
		cursor: pointer;
	}
	.gone {
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	/* Next to each other on a phone too: the reason takes two lines, clear of the tear in the paper */
	@media (max-width: 640px) {
		.gone {
			max-width: 8em;
			line-height: 1.5;
			text-align: right;
		}
	}
</style>

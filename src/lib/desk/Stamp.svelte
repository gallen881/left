<script lang="ts">
	// The owner's stamp: what the site and its owner are called, and how others see the site from outside. A browser's tab, the card a chat shows for a link
	// and the name card on the desk are changed right where they are drawn.
	import { page } from '$app/state';
	import favicon from '../assets/favicon.svg';
	import { DESCRIPTION_MAX, OWNER_MAX, TITLE_MAX, UNNAMED, type Site, type SiteChange } from '../site';
	import Sketch from '../Sketch.svelte';
	import { cardFrom, iconFrom } from './picture';

	let { onstamp, onclose }: { onstamp: (change: SiteChange) => Promise<boolean>; onclose: () => void } = $props();

	const site = $derived<Site>(page.data.site);
	/** What was never changed is empty, and shows faintly in the field instead */
	const written = (key: 'title' | 'owner' | 'description') => (site[key] === UNNAMED[key] ? '' : site[key]);
	let title = $state(written('title'));
	let owner = $state(written('owner'));
	let description = $state(written('description'));
	/** undefined: not touched; null: back to how it came */
	let picked = $state<{ icon?: string | null; card?: string | null }>({});
	const icon = $derived(picked.icon === undefined ? site.icon : picked.icon);
	const card = $derived(picked.card === undefined ? site.card : picked.card);

	let message = $state('');
	let pending = $state(false);
	let stamped = $state(false);

	const KINDS = 'image/*,.svg,.ico';
	async function pick(e: Event & { currentTarget: HTMLInputElement }, which: 'icon' | 'card') {
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = ''; // So the same file can be picked again
		if (!file) return;
		message = '';
		const picture = await (which === 'icon' ? iconFrom : cardFrom)(file);
		if (picture) picked[which] = picture;
		else message = `「${file.name}」打不開，請換成 PNG 或 JPG。`;
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (pending) return;
		const change: SiteChange = { ...picked };
		if (title.trim() !== written('title')) change.title = title;
		if (owner.trim() !== written('owner')) change.owner = owner;
		if (description.trim() !== written('description')) change.description = description;
		if (Object.keys(change).length) {
			pending = true;
			const saved = await onstamp(change);
			pending = false;
			if (!saved) return;
			stamped = true;
			await new Promise((r) => setTimeout(r, 420));
		}
		onclose();
	}
</script>

<form onsubmit={submit} class={{ stamped }}>
	<div class="browser">
		<div class="tab">
			<div class="icon">
				<label class="named" data-name="換圖示">
					<input class="visually-hidden" type="file" accept={KINDS} aria-label="換網站的圖示" onchange={(e) => pick(e, 'icon')} />
					<img src={icon ?? favicon} alt="" width="48" height="48" />
					<span class="slip"><Sketch name="camera" /></span>
				</label>
				{#if icon}
					<button class="slip back named" type="button" aria-label="換回原來的圖示" data-name="原來的圖示" onclick={() => (picked.icon = null)}><Sketch name="undo" /></button>
				{/if}
			</div>
			<input class="pencil-field" bind:value={title} maxlength={TITLE_MAX} autocomplete="off" placeholder={UNNAMED.title} aria-label="網站的名字" />
		</div>
		<!-- The page under the tab -->
		<div class="page" aria-hidden="true"><span>{page.url.host}</span></div>
	</div>

	<div class="card">
		<div class="picture">
			<label class="named" data-name="換相片">
				<input class="visually-hidden" type="file" accept={KINDS} aria-label="換連結卡片上的相片" onchange={(e) => pick(e, 'card')} />
				{#if card ?? site.photo}<img src={card ?? site.photo} alt="" width="1200" height="630" />{/if}
				<span class="slip"><Sketch name="camera" /></span>
			</label>
			{#if card}
				<button class="slip back named" type="button" aria-label="換回書桌的照片" data-name="書桌的照片" onclick={() => (picked.card = null)}><Sketch name="undo" /></button>
			{/if}
		</div>
		<p class="name" aria-hidden="true">{title.trim() || UNNAMED.title}</p>
		<textarea class="pencil-field" bind:value={description} maxlength={DESCRIPTION_MAX} rows="3" placeholder={UNNAMED.description} aria-label="連結卡片上的介紹"></textarea>
		<p class="host" aria-hidden="true">{page.url.host}</p>
	</div>

	<!-- A folded card standing on the desk, as at a meeting: whose desk this is -->
	<label class="plate">
		<span>書桌的主人：</span>
		<input class="pencil-field" bind:value={owner} maxlength={OWNER_MAX} autocomplete="off" spellcheck="false" placeholder={UNNAMED.owner} />
	</label>

	<p class="message" role="alert">{message}</p>
	<div class="actions">
		<button class="pencil-button quiet" type="button" onclick={onclose}>放回抽屜</button>
		<button class="pencil-button confirm" aria-busy={pending}>蓋章</button>
	</div>
</form>

<style>
	/* The tab of a folder standing up from its page, as in a browser */
	.browser {
		margin: 0.5rem 0 1.5rem;
		filter: drop-shadow(0 1px 1px rgb(45 32 20 / 0.14)) drop-shadow(0 6px 9px rgb(45 32 20 / 0.16));
	}
	.tab {
		position: relative;
		display: flex;
		align-items: center;
		gap: 1.4rem;
		width: 94%;
		padding: 0.95rem 1.9rem 0.8rem 1.4rem;
		isolation: isolate;
	}
	.tab::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: var(--paper);
		clip-path: polygon(0 100%, 0 0, calc(100% - 20px) 0, 100% 100%);
	}
	.tab .pencil-field {
		min-width: 0;
		font-size: var(--step-1);
		line-height: 1.5;
	}
	.page {
		margin-top: -1px; /* Lying askew, there would be a hairline between the two */
		padding: 0.4rem 1.4rem 0.7rem;
		background: var(--paper);
	}
	.page span {
		display: block;
		overflow: hidden;
		padding: 0 0.8em;
		background: rgb(52 48 44 / 0.06);
	}
	.page,
	.host {
		color: var(--graphite-soft);
		font-size: var(--step--1);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.card {
		padding: 8px 8px 0.7rem;
		background: #fffdf9;
		box-shadow: var(--shadow-paper);
		transform: rotate(0.7deg);
	}
	.card > :not(.picture) {
		margin-inline: 0.5rem;
	}
	.card .pencil-field {
		width: calc(100% - 1rem);
		font-size: 0.9375rem;
		line-height: 1.65;
		resize: none;
	}
	.name {
		overflow: hidden;
		margin: 0.55rem 0 0;
		font-size: var(--step-0);
		line-height: 1.5;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.host {
		overflow: hidden;
		margin: 0.35rem 0 0;
	}

	/* Seen from the left: the front leans back, and on the right the inside of its other half shows */
	.plate {
		--side: 20px;
		position: relative;
		display: flex;
		align-items: baseline;
		gap: 0.2rem; /* The colon brings its own space */
		width: 94%;
		margin: 1.3rem auto 0;
		padding: 0.75rem calc(var(--side) + 1.3rem) 0.8rem 1.4rem;
		isolation: isolate;
		filter: drop-shadow(0 1px 1px rgb(45 32 20 / 0.16)) drop-shadow(3px 7px 6px rgb(45 32 20 / 0.2));
		cursor: text;
	}
	.plate::before,
	.plate::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
	}
	.plate::before {
		background: linear-gradient(180deg, #fffdf9, var(--paper) 55%, #f1ede5);
		clip-path: polygon(9px 0, calc(100% - var(--side) - 7px) 0, calc(100% - var(--side)) 100%, 0 100%);
	}
	.plate::after {
		background: linear-gradient(100deg, #b9b1a3, #d5cec1);
		clip-path: polygon(calc(100% - var(--side) - 7.5px) 0, 100% 84%, calc(100% - var(--side) - 0.5px) 100%);
	}
	.plate span {
		flex: none;
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	.plate .pencil-field {
		min-width: 0;
		font-size: var(--step-1);
		line-height: 1.5;
	}

	.icon,
	.picture {
		position: relative;
	}
	.icon {
		flex: none;
	}
	label {
		display: block;
		cursor: pointer;
	}
	img {
		display: block;
		transition: translate 220ms var(--ease-out);
	}
	.icon img {
		width: 48px;
		height: 48px;
		object-fit: contain;
	}
	.icon label:hover img {
		translate: 0 -2px;
	}
	.picture img {
		width: 100%;
		height: auto;
	}
	.picture label {
		min-height: 6rem;
		background: linear-gradient(160deg, #d8d2c2, #bfb8a6);
	}
	label.named:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 3px;
	}
	label.named:has(:focus-visible)::after {
		opacity: 1;
	}
	/* What can be done with the picture, on a small piece of paper at its corner */
	.slip {
		position: absolute;
		padding: 6px;
		border: 0;
		background: var(--paper);
		box-shadow: var(--shadow-paper);
		font-size: 0.8rem;
		cursor: pointer;
	}
	.picture .slip {
		right: -4px;
		bottom: -8px;
		transform: rotate(-3deg);
	}
	.picture .back {
		top: -4px;
		bottom: auto;
	}
	/* Easier to hit with a finger than it looks */
	.back::before {
		content: '';
		position: absolute;
		inset: -9px;
	}
	/* At the edge of the sheet: its name goes inwards, not over the edge */
	.picture .back::after {
		right: 0;
		left: auto;
		transform: rotate(-1deg);
	}
	.icon .slip {
		right: -15px;
		bottom: -9px;
		padding: 4px;
		font-size: 0.6rem;
	}
	.icon .back {
		top: -11px;
		bottom: auto;
	}

	/* Room for the message is kept from the start, so the layout does not jump when it appears */
	.message {
		min-height: 1.8em;
		margin: 0.7rem 0 0.2rem;
		font-size: var(--step--1);
	}

	/* The stamp comes down on all of them */
	.stamped .browser,
	.stamped .card,
	.stamped .plate {
		animation: press 380ms var(--ease-out);
	}
	.stamped .card,
	.stamped .plate {
		animation-delay: 40ms;
	}
	@keyframes press {
		30% {
			scale: 0.965;
		}
	}
</style>

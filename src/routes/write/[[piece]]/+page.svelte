<script lang="ts">
	// Pen and paper: a blank sheet to write something new, make an album or edit an earlier piece. Unfinished work stays in this browser.
	import { onMount, tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import '#lib/assets/article-hand/article-hand.css';
	import BackTag from '#lib/BackTag.svelte';
	import Backdrop from '#lib/Backdrop.svelte';
	import Meta from '#lib/Meta.svelte';
	import PhotoTray, { printOf, type Print } from '#lib/desk/PhotoTray.svelte';
	import Rip from '#lib/desk/Rip.svelte';
	import { imagesIn, readyPhoto, sendPhoto } from '#lib/desk/send-photo.ts';
	import TearButton from '#lib/desk/TearButton.svelte';
	import { local } from '#lib/local.ts';
	import Miniature from '#lib/Miniature.svelte';
	import type { AlbumPhoto } from '#lib/photos.ts';
	import Sketch from '#lib/Sketch.svelte';
	import Whereabouts from '#lib/Whereabouts.svelte';
	import type { PageProps } from './$types';

	interface Draft {
		type: 'article' | 'essay' | 'album';
		title: string;
		/** The summary of an article, or the description of an album */
		summary: string;
		body: string;
		photos: AlbumPhoto[];
		/** The book an article goes in; 0 for a new one with this title */
		book: number;
		bookTitle: string;
	}

	let { data, form }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const BLANK: Draft = { type: 'article', title: '', summary: '', body: '', photos: [], book: data.books[0]?.id ?? 0, bookTitle: '' };

	// svelte-ignore state_referenced_locally
	const start: Draft = (form?.type ? form : data.was) ?? BLANK;
	const blank = $derived<Draft>(data.was ?? BLANK);
	let type = $state(start.type);
	let title = $state(start.title);
	let summary = $state(start.summary);
	let body = $state(start.body);
	let book = $state(start.book);
	let bookTitle = $state(start.bookTitle);
	let prints = $state(start.photos.map(printOf));
	let pending = $state(false);
	let edited = $state(false); // Changed since it was sent: the earlier error need not be shown any more
	let sheet = $state<HTMLFormElement>();
	let paper = $state<HTMLTextAreaElement>();
	let tray = $state<PhotoTray>();
	/** The unfinished draft from last time was put aside; press again to get it back */
	let restored = $state(false);
	let aside = $state.raw<Draft | null>(null);
	// svelte-ignore state_referenced_locally
	let place = $state(form && 'place' in form && form.place === false ? 'drawer' : 'desk');
	const full = $derived(data.full.includes(type === 'article' ? 'book' : type));
	/** Something new for the desk. An article in a book that is already there is not */
	const placing = $derived(type === 'article' ? !book : !data.was);
	/** The book it was in is left empty */
	const leaving = $derived(data.alone && book !== data.was?.book ? data.books.find((b) => b.id === data.was?.book)?.title : null);
	const where = $derived(full ? 'drawer' : place);
	let ready = $state(false);
	// svelte-ignore state_referenced_locally
	let html = $state<string | null>(form && 'html' in form ? (form.html ?? null) : null);
	/** Why a photo could not be added */
	let trouble = $state('');
	/** Photos on their way into the article, developing one by one */
	let coming = $state<{ url: string; sent: number }[]>([]);
	let tear = $state<'whole' | 'half' | 'torn'>('whole');

	const key = $derived(`draft:${page.params.piece ?? 'new'}`);
	const photos = $derived(prints.filter((p) => p.file).map(({ file, caption }) => ({ file, caption })));
	const developing = $derived(coming.length > 0 || (type === 'album' && prints.some((p) => p.state === 'queued' || p.state === 'sending')));
	const same = (a: Draft, b: Draft) => a.title === b.title && a.summary === b.summary && a.body === b.body && a.bookTitle === b.bookTitle && (!data.was || a.book === b.book) && JSON.stringify(a.photos) === JSON.stringify(b.photos);

	function lay(d: Draft) {
		({ type, title, summary, body, book, bookTitle } = d);
		if (book && !data.books.some((b) => b.id === book)) ({ book } = BLANK); // Gone since
		prints = (d.photos ?? []).map(printOf);
	}

	onMount(() => {
		const saved = local.get(key);
		if (saved && !form) {
			lay({ ...BLANK, ...JSON.parse(saved) });
			restored = true;
		}
		ready = true;
	});

	$effect(() => {
		const now = { type, title, summary, body, photos, book, bookTitle };
		if (!ready) return;
		if (same(now, blank)) local.remove(key);
		else local.set(key, JSON.stringify(now));
	});

	function startOver() {
		const now = { type, title, summary, body, photos, book, bookTitle };
		lay(aside ?? blank);
		aside = aside ? null : now;
	}

	/** Puts a photo where the writing is, as a paragraph of its own */
	async function paste(files: File[]) {
		trouble = '';
		for (const file of files) {
			const blob = await readyPhoto(file);
			if (!blob) {
				trouble = `「${file.name}」打不開，請換成 JPG、PNG 或 WebP。`;
				continue;
			}
			const url = URL.createObjectURL(blob);
			coming.push({ url, sent: 0 });
			const film = coming[coming.length - 1];
			try {
				const name = await sendPhoto(blob, (share) => (film.sent = share));
				await drop(`![](/media/${name})`);
			} catch (e) {
				trouble = (e as Error).message;
			}
			coming = coming.filter((c) => c.url !== url);
			URL.revokeObjectURL(url);
		}
	}

	async function drop(line: string) {
		// Leave the sheet alone while an input method is still composing a character
		while (composing) await new Promise((r) => setTimeout(r, 120));
		const at = paper?.selectionEnd ?? body.length;
		const before = body.slice(0, at).trimEnd(), after = body.slice(at).trimStart();
		const top = (before ? `${before}\n\n` : '') + line + '\n\n';
		body = top + after;
		edited = true;
		await tick();
		paper?.setSelectionRange(top.length, top.length);
	}
	let composing = false;

	/** Images dropped or pasted: into the album for an album, otherwise into the text */
	function take(e: DragEvent | ClipboardEvent) {
		const files = imagesIn(('dataTransfer' in e ? e.dataTransfer : e.clipboardData)?.files);
		if (!files.length || html !== null) return;
		e.preventDefault();
		if (type === 'album') tray?.add(files);
		else paste(files);
	}

	async function remove() {
		const res = await fetch(`/tools/pieces/${page.params.piece}`, { method: 'DELETE', headers: { accept: 'application/json' } }).catch(() => null);
		if (res?.ok || res?.status === 404) return true;
		trouble = (await res?.json().catch(() => null))?.message ?? '沒有撕成，請再試一次。';
		return false;
	}
	function away() {
		ready = false;
		local.remove(key);
		goto('/');
	}

	const BOOK = '#4f6478', NOTE = '#f3e3a1', ALBUM = '#5a4a3f';
	const kind = $derived(({ article: 'book', essay: 'sticky', album: 'album' } as const)[type]);
	const color = $derived({ article: BOOK, essay: NOTE, album: ALBUM }[type]);
	const what = $derived({ article: '這篇文章', essay: '這張便利貼', album: '這本相簿' }[type]);
	/** Without a summary the beginning of the article is used, so show that sentence faintly in the field */
	const opening = $derived(body.replace(/!\[.*?\]\(.*?\)/g, '').replace(/[#>*_`\[\]-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40));

	/** The pen stops at whatever is missing */
	const missing = $derived(
		type === 'album' ? (title.trim() ? '[type=file]' : '[name=title]')
		: type === 'essay' || !body.trim() ? '[name=body]'
		: !book && !bookTitle.trim() ? '[name=bookTitle]'
		: title.trim() ? '[name=body]' : '[name=title]'
	);

	const heading = $derived(data.was ? `修改${what}` : { article: '寫一篇文章', essay: '寫一張便利貼', album: '做一本相簿' }[type]);
</script>

<Meta title={heading} />
<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<Backdrop src={data.backdrop} />
<BackTag />
<main class="desk-side">
	<form
		class={['sheet', type, tear]}
		method="POST"
		enctype="multipart/form-data"
		bind:this={sheet}
		oninput={() => (edited = true)}
		onpaste={take}
		ondrop={take}
		ondragover={(e) => e.dataTransfer?.types.includes('Files') && e.preventDefault()}
		action="?/save"
		{@attach enhance(({ action, cancel }) => {
			trouble = '';
			if (type === 'album' && prints.some((p) => p.state === 'failed')) {
				trouble = '有相片沒有傳成：按一下再傳一次，或拿掉它。';
				return cancel();
			}
			pending = true;
			return async ({ result, update }) => {
				if (result.type === 'redirect') {
					ready = false;
					local.remove(key);
				}
				await update({ reset: false });
				pending = edited = false;
				if (result.type === 'failure') {
					html = null;
					await tick();
					sheet?.querySelector<HTMLElement>(missing)?.focus();
				}
				if (action.search === '?/preview' && result.type === 'success') html = String(result.data?.html ?? '');
			};
		})}
	>
		<h1 class="visually-hidden">{heading}</h1>
		{#if restored}
			{const name = $derived(aside ? '拿回剛才的草稿' : data.was ? '回到原本的內容' : '換一張白紙')}
			<button class="icon named over" type="button" aria-label={name} data-name={name} onclick={startOver}><Sketch name={aside ? 'redo' : 'undo'} /></button>
		{/if}

		<div class="writing" hidden={html !== null}>
			{#if !data.was}
				<fieldset class="pick">
					<legend class="visually-hidden">要寫成什麼</legend>
					<label class="named" data-name="文章">
						<input class="visually-hidden" type="radio" name="type" value="article" aria-label="文章，寫在一本書裡" bind:group={type} />
						<Miniature kind="book" color={BOOK} />
					</label>
					<label class="named" data-name="隨筆">
						<input class="visually-hidden" type="radio" name="type" value="essay" aria-label="隨筆，會變成一張便利貼" bind:group={type} />
						<Miniature kind="sticky" color={NOTE} />
					</label>
					<label class="named" data-name="相簿">
						<input class="visually-hidden" type="radio" name="type" value="album" aria-label="相簿，會變成一本相簿" bind:group={type} />
						<Miniature kind="album" color={ALBUM} />
					</label>
				</fieldset>
			{/if}
			{#if type === 'article'}
				<fieldset class="pick books">
					<legend class="visually-hidden">寫在哪一本書裡</legend>
					{#each data.books as b (b.id)}
						<label>
							<input class="visually-hidden" type="radio" name="book" value={b.id} bind:group={book} />
							<Miniature kind="book" color={b.color} />
							<span>{b.title}</span>
						</label>
					{/each}
					<label class="named" data-name="新的書">
						<input class="visually-hidden" type="radio" name="book" value={0} aria-label="一本新的書" bind:group={book} />
						<Miniature kind="book" />
					</label>
				</fieldset>
				{#if leaving}<p class="leaving">「{leaving}」裡沒有別的文章，會一起收走</p>{/if}
				{#if !book}
					<input class="pencil-field book-title" name="bookTitle" bind:value={bookTitle} autocomplete="off" placeholder="書名" aria-label="新的書的書名" />
				{/if}
			{/if}
			{#if type !== 'essay'}
				{const album = $derived(type === 'album')}
				<input class="pencil-field title" name="title" bind:value={title} autocomplete="off" placeholder={album ? '相簿名' : '標題'} aria-label={album ? '相簿名' : '標題'} />
				<input class="pencil-field" name="summary" bind:value={summary} autocomplete="off" placeholder={(!album && opening) || (album ? '說明' : '簡介')} aria-label={album ? '相簿的說明，可以不寫' : '一句話簡介，不寫的話會用文章開頭代替'} />
			{/if}
			{#if type === 'album'}
				<PhotoTray bind:this={tray} bind:photos={prints} bind:trouble />
				<input type="hidden" name="photos" value={JSON.stringify(photos)} />
			{:else}
				<textarea
					class={{ short: type === 'essay' }}
					name="body"
					bind:this={paper}
					bind:value={body}
					oncompositionstart={() => (composing = true)}
					oncompositionend={() => (composing = false)}
					aria-label="內容，可以用 Markdown"
				></textarea>
			{/if}
		</div>

		{#if html !== null}
			<div class="proof article-hand">
				{#if type === 'article'}<h2>{title || '標題'}</h2>{/if}
				<div class="prose">{@html html}</div>
			</div>
		{/if}

		{#if placing}
			<fieldset class="pick where">
				<legend class="visually-hidden">寫好放在哪裡</legend>
				<label class="named" data-name={full ? '桌上滿了' : `桌上・約 ${data.minutes} 分`}>
					<input class="visually-hidden" type="radio" name="place" value="desk" aria-label={full ? '桌上滿了，放不下' : `擺到桌上，會重新拍照，大約 ${data.minutes} 分鐘；拍好之前先放在右邊抽屜`} disabled={full} checked={where === 'desk'} onchange={() => (place = 'desk')} />
					<Whereabouts where="desk" {kind} {color} />
				</label>
				<label class="named" data-name="抽屜">
					<input class="visually-hidden" type="radio" name="place" value="drawer" aria-label="收在右邊抽屜" checked={where === 'drawer'} onchange={() => (place = 'drawer')} />
					<Whereabouts where="drawer" {kind} {color} />
				</label>
			</fieldset>
		{/if}
		<p class="message" role="alert">{trouble || (!edited && form && 'message' in form ? form.message : '')}</p>
		<div class="actions">
			<!-- Enter in a field presses the first button of a form: that has to be the one that saves, not the one that previews -->
			<button class="visually-hidden" tabindex="-1" aria-hidden="true" disabled={pending || developing}></button>
			{#if tear === 'half'}
				<button class="pencil-button" type="button" onclick={() => (tear = 'whole')}>不撕了</button>
			{/if}
			{#if data.was}
				<span class={['tear', { confirm: tear === 'half' }]}><TearButton bind:tear {what} cost={type === 'album' ? `${prints.length} 張相片也拿不回來` : data.alone ? '撕了就拿不回來，書也會一起收走' : undefined} onremove={remove} ontorn={away} /></span>
			{/if}
			{#if tear !== 'half'}
				{#if html !== null}
					<button class="icon named" type="button" aria-label="繼續寫" data-name="繼續寫" onclick={() => (html = null)}><Sketch name="pencil" /></button>
				{:else if type !== 'album'}
					<button class="icon named" formaction="?/preview" aria-label="先看看樣子" data-name="看看樣子" disabled={pending}><Sketch name="glasses" /></button>
					<label class="icon named" data-name="放相片">
						<input class="visually-hidden" type="file" accept="image/*" multiple aria-label="在內文裡放相片" onchange={(e) => (paste(imagesIn(e.currentTarget.files)), (e.currentTarget.value = ''))} />
						<Sketch name="camera" />
					</label>
					{#each coming as c (c.url)}
						<span class="coming" role="img" aria-label="相片正在傳"><img src={c.url} alt="" style:opacity={0.1 + 0.9 * c.sent} style:filter="blur({(4 - 4 * c.sent).toFixed(1)}px)" /></span>
					{/each}
				{/if}
				<button class="pencil-button confirm" aria-busy={pending || developing} disabled={pending || developing}>{data.was ? '改好了' : '發布'}</button>
			{/if}
		</div>
		{#if tear === 'half'}<Rip up />{/if}
	</form>
</main>

<style>
	.desk-side {
		min-height: 100vh;
		padding: clamp(4.5rem, 10vh, 7rem) 1.5rem 6rem;
	}
	.sheet {
		max-width: 44rem;
		margin: 0 auto;
		padding: clamp(2.5rem, 6vw, 4rem) clamp(1.5rem, 6vw, 4.5rem) clamp(2rem, 4vw, 3rem);
		background: var(--paper);
		box-shadow: var(--shadow-paper);
	}
	.sheet {
		position: relative;
		transition:
			background-color 320ms ease,
			max-width 320ms var(--ease-out);
	}
	/* For an essay, this sheet is the sticky note itself */
	.sheet.essay {
		max-width: 32rem;
		background: #f3e3a1;
	}
	/* Albums need room to spread out */
	.sheet.album {
		max-width: 60rem;
	}
	.sheet {
		--rip-at: 36%;
	}
	/* The whole sheet is torn and its halves fall apart: a crack opens in the middle of the same sheet and widens */
	.sheet.torn {
		animation: come-apart 460ms cubic-bezier(0.5, 0, 0.9, 0.6) both;
	}
	@keyframes come-apart {
		from {
			clip-path: polygon(0 0, 36% 0, 34% 16%, 37% 34%, 34% 52%, 36% 70%, 33% 86%, 36% 100%, 0 100%, 0 0, 36% 0, 100% 0, 100% 100%, 36% 100%, 33% 86%, 36% 70%, 34% 52%, 37% 34%, 34% 16%, 36% 0);
		}
		to {
			clip-path: polygon(0 0, 28% 0, 26% 16%, 29% 34%, 25% 52%, 27% 70%, 23% 86%, 26% 100%, 0 100%, 0 0, 28% 0, 100% 0, 100% 100%, 50% 100%, 46% 86%, 48% 70%, 45% 52%, 47% 34%, 43% 16%, 44% 0);
			opacity: 0;
			transform: translateY(150px) rotate(3deg);
		}
	}
	.icon {
		padding: 0.5rem;
		border: 0;
		background: none;
		cursor: pointer;
	}
	label.icon:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 3px;
	}
	label.icon:has(:focus-visible)::after {
		opacity: 1;
	}
	.coming {
		width: 46px;
		padding: 3px 3px 9px;
		background: #fffdf9;
		box-shadow: 1px 2px 5px -1px rgb(45 32 20 / 0.36);
		transform: rotate(-3deg);
	}
	.coming img {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		background: #cfc8b7;
		transition:
			opacity 600ms ease,
			filter 600ms ease;
	}
	.tear {
		display: flex;
		align-items: center;
		gap: 0.4rem 1rem;
	}
	.icon:hover {
		color: var(--graphite);
	}
	.over {
		position: absolute;
		top: 1.2rem;
		left: 1.4rem;
	}
	.where {
		margin: 1.8rem 0 0.6rem;
	}
	.where label {
		width: 132px;
		padding-top: 1rem;
	}
	.pencil-field {
		margin-bottom: 1.3rem;
	}
	.title {
		font-size: var(--step-2);
	}
	/* The books on the desk, in their own colours */
	.books {
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0.8rem 1.1rem;
	}
	.books label {
		width: 92px;
		font-size: var(--step--1);
		line-height: 1.45;
		text-align: center;
	}
	.books span {
		display: block;
		margin-top: 0.35rem;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	/* Only the names tell them apart, so those stay readable */
	.books label:not(:has(:checked)) > span {
		opacity: 1;
		color: var(--graphite-soft);
	}
	.leaving {
		margin: -1rem 0 1.4rem;
		color: var(--graphite-soft);
		font-size: var(--step--1);
	}
	input::placeholder {
		color: var(--graphite-soft);
		opacity: 1;
	}
	/* Ruled paper */
	textarea {
		display: block;
		width: 100%;
		min-height: calc(2.2rem * 11);
		padding: 0;
		border: 0;
		background: repeating-linear-gradient(180deg, transparent 0 calc(2.2rem - 1px), color-mix(in srgb, var(--graphite) 16%, transparent) calc(2.2rem - 1px) 2.2rem) local;
		color: var(--graphite);
		font: inherit;
		font-size: 1.125rem;
		line-height: 2.2rem;
		resize: none;
		field-sizing: content;
	}
	textarea:focus-visible {
		outline: 2px solid transparent;
		box-shadow: none;
		background-image: repeating-linear-gradient(180deg, transparent 0 calc(2.2rem - 1px), color-mix(in srgb, var(--graphite) 42%, transparent) calc(2.2rem - 1px) 2.2rem);
	}
	textarea.short {
		min-height: calc(2.2rem * 5);
	}
	.proof {
		margin-bottom: 1.6rem;
	}
	.proof h2 {
		margin: 0 0 1.4rem;
		font-size: var(--step-3);
		font-weight: 400;
		line-height: 1.3;
	}
	.message {
		min-height: 1.8em;
		margin: 0.5rem 0;
	}
	/* The pictures have room around them: the first one starts where the writing above it does */
	.actions {
		margin-left: -0.5rem;
	}
	.actions > .pencil-button:not(.confirm) {
		margin-left: 0.5rem;
	}
	@media (max-width: 640px) {
		.desk-side {
			padding: calc(5.2rem + env(safe-area-inset-top)) 0.6rem calc(3rem + env(safe-area-inset-bottom));
		}
		.sheet {
			padding: 2.4rem 1.35rem 1.8rem;
		}
		.over {
			top: 0.6rem;
			left: 0.85rem;
		}
		.sheet:has(.over) {
			padding-top: 3.6rem;
		}
		.pick {
			gap: 1rem;
		}
		.pick label {
			flex: 0 1 104px;
			min-width: 0;
		}
		.where label {
			flex: 0 1 132px;
		}
		.books {
			gap: 0.5rem;
		}
		.books label {
			flex: 0 0 calc((100% - 1rem) / 3);
		}
		.actions {
			gap: 0.4rem 0.8rem;
		}
	}
	button:disabled {
		color: var(--graphite-soft);
		cursor: default;
	}
</style>

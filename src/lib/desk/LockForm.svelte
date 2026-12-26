<script lang="ts">
	// Unlocking with a password: a lock, a line to write on, a key. There is only one owner, so no account name is asked for.
	import Padlock from '../Padlock.svelte';
	import Sketch from '../Sketch.svelte';

	let { onunlock }: { onunlock: () => Promise<void> } = $props();

	let password = $state('');
	let message = $state('');
	let pending = $state(false);
	let shaking = $state(false);
	let open = $state(false);
	let field: HTMLInputElement | undefined = $state();

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (pending) return;
		pending = true;
		message = '';
		try {
			const res = await fetch('/tools/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
			if (res.ok) {
				open = true;
				await new Promise((r) => setTimeout(r, 280)); // The shackle springs open first, then the drawer slides out
				return await onunlock();
			}
			message = (await res.json().catch(() => null))?.message ?? '現在打不開，請稍後再試。';
		} catch {
			message = '連不上伺服器，請稍後再試。';
		} finally {
			pending = false;
		}
		shaking = true;
		password = '';
		field?.focus();
	}
</script>

<form onsubmit={submit}>
	<div class="lock"><Padlock {open} {shaking} onshaken={() => (shaking = false)} /></div>
	<label class="visually-hidden" for="lock-password">密碼</label>
	<div class="line">
		<input
			class="pencil-field"
			bind:this={field}
			bind:value={password}
			id="lock-password"
			type="password"
			autocomplete="current-password"
			aria-invalid={!!message}
			aria-describedby={message ? 'lock-message' : undefined}
		/>
		<button class="named" type="submit" aria-label="打開抽屜" data-name="打開" aria-disabled={pending}><Sketch name="key" /></button>
	</div>
	<p id="lock-message" role="alert">{message}</p>
</form>

<style>
	.lock {
		width: 104px;
		margin: 0.4rem auto 1.5rem;
	}
	.line {
		display: flex;
		align-items: flex-end;
		gap: 0.5rem;
	}
	input {
		text-align: center;
		letter-spacing: 0.2em;
	}
	button {
		flex: none;
		padding: 0.5rem;
		border: 0;
		background: none;
		cursor: pointer;
	}
	button :global(svg) {
		transition: rotate 220ms var(--ease-out);
	}
	button:hover :global(svg) {
		rotate: -14deg;
	}
	/* Room for the message is kept from the start, so the layout does not jump when it appears */
	p {
		min-height: 1.8em;
		margin: 0.5rem 0 0;
		text-align: center;
	}
</style>

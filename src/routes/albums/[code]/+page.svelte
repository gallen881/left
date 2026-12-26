<script lang="ts">
	import Meta from '#lib/Meta.svelte';
	import Reading from '#lib/Reading.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Meta title={data.title} description={data.description} />

<Reading byline="{data.date}・{data.photos.length} 張" title={data.title} isDemo={data.isDemo} accent={data.accent} edit={data.edit} wide>
	{#if data.description}<p class="description">{data.description}</p>{/if}
	<ul class="prints">
		{#each data.photos as p, i}
			<li style:--tilt="{[-1.2, 0.8, -0.5, 1.1, -0.9, 0.6][i % 6]}deg">
				<a href={p.src}>
					<img src={p.small} alt={p.caption} width={p.width} height={p.height} loading={i < 2 ? 'eager' : 'lazy'} />
				</a>
				{#if p.caption}<p>{p.caption}</p>{/if}
			</li>
		{/each}
	</ul>
</Reading>

<style>
	.description {
		max-width: 38em;
		margin: -0.6rem 0 2.4rem;
		font-size: 1.125rem;
		line-height: 1.9;
	}
	.prints {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
		gap: 2.4rem 2rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@media (max-width: 640px) {
		.prints {
			gap: 1.8rem;
		}
	}
	.prints li {
		padding: 12px 12px 4px;
		background: #fffdf9;
		box-shadow: 1px 3px 10px -3px rgb(45 32 20 / 0.35);
		transform: rotate(var(--tilt));
	}
	.prints a {
		display: block;
	}
	.prints img {
		display: block;
		width: 100%;
		height: auto;
	}
	.prints p {
		margin: 0.5rem 0.2rem 0.4rem;
		font-size: var(--step-0);
		line-height: 1.5;
	}
</style>

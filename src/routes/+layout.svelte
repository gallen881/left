<script lang="ts">
	import '@fontsource/iansui/400.css';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={data.site.icon ?? favicon} />
</svelte:head>

{@render children()}

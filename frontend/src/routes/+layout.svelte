<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import '@fontsource-variable/geist';
	import '#lib/app.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>SIMDIA</title>
</svelte:head>

{@render children()}

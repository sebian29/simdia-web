<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import '@fontsource-variable/geist';
	import '#lib/app.css';
	import { onMount } from 'svelte';
	import { identitas } from '#lib/identitas.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => identitas.muat());
</script>

<svelte:head>
	<link rel="icon" href={identitas.isi?.logoSitus ?? favicon} />
</svelte:head>

{@render children()}

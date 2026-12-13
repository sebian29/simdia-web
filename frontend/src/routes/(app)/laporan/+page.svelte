<script lang="ts">
	import { JUDUL_LAPORAN } from '#lib/laporan.ts';
</script>

<svelte:head><title>Laporan - SIMDIA</title></svelte:head>

<h1>Laporan</h1>

<ul>
	{#each Object.entries(JUDUL_LAPORAN) as [jenis, judul] (jenis)}
		<li><a href="/laporan/{jenis}">{judul}</a></li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
	}
</style>

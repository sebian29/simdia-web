<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import Ikon from './Ikon.svelte';

	let { ukuran = '2.25rem' }: { ukuran?: string } = $props();
</script>

{#if identitas.isi?.logoSitus}
	<img src={identitas.isi.logoSitus} alt="" style:width={ukuran} style:height={ukuran} />
{:else}
	<span style:width={ukuran} style:height={ukuran} aria-hidden="true"><Ikon nama="barang" /></span>
{/if}

<style>
	img {
		flex: none;
		object-fit: contain;
	}

	span {
		display: grid;
		flex: none;
		place-items: center;
		color: var(--atas-utama);
		background: var(--utama);
		border-radius: var(--radius-kartu);
	}
</style>

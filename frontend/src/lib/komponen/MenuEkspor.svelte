<script lang="ts">
	import { keExcel, kePdf, type Lembar } from '#lib/ekspor.ts';
	import Ikon from './Ikon.svelte';
	import Menu from './Menu.svelte';

	type Props = {
		/** Dipanggil saat dipilih, supaya berkas sama dengan yang tampil. */
		lembar: () => Lembar;
		mati?: boolean;
	};

	let { lembar, mati = false }: Props = $props();

	let pesan = $state('');

	async function unduh(buat: (l: Lembar) => Promise<void>) {
		pesan = '';
		if (mati) return;
		try {
			await buat(lembar());
		} catch (sebab) {
			console.error(sebab);
			pesan = 'Berkas gagal dibuat. Coba lagi.';
		}
	}
</script>

<div class="ekspor tak-cetak">
	<Menu label="Ekspor">
		{#snippet tombol()}<Ikon nama="unduh" /> Ekspor{/snippet}
		{#snippet children(tutup)}
			<button type="button" class="butir" onclick={() => (tutup(), unduh(keExcel))}>
				Excel (.xlsx)
			</button>
			<button type="button" class="butir" onclick={() => (tutup(), unduh(kePdf))}>PDF (.pdf)</button>
		{/snippet}
	</Menu>
	{#if pesan}<p role="alert">{pesan}</p>{/if}
</div>

<style>
	p {
		margin: 0.25rem 0 0;
	}
</style>

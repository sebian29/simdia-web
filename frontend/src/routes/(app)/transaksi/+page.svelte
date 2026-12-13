<script lang="ts">
	import { onMount } from 'svelte';
	import { rupiah } from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { Daftar } from '#lib/daftar.svelte.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { LABEL_JENIS } from '#lib/transaksi.ts';
	import { namaUnit } from '#lib/unit.ts';

	type Transaksi = components['schemas']['Transaksi'];

	let cari = $state('');
	let kataDicari = '';
	const daftar = new Daftar<Transaksi>((halaman) =>
		ambil(api.GET('/api/transaksi', { params: { query: { halaman, cari: kataDicari } } }))
	);
	let unit = $state.raw<(id: string) => string>((id) => id);
	let galatUnit = $state('');

	let kolom = $derived<Kolom<Transaksi>[]>([
		{ judul: 'Tanggal', isi: (t) => t.tanggal },
		{ judul: 'Nomor dokumen', isi: (t) => t.nomorDokumen },
		{ judul: 'Jenis', isi: (t) => LABEL_JENIS[t.jenis] },
		{
			judul: 'Unit',
			isi: (t) =>
				t.unitTujuanId ? `${unit(t.unitId)} ke ${unit(t.unitTujuanId)}` : unit(t.unitId)
		},
		{ judul: 'Total', isi: (t) => rupiah(t.total) },
		{ judul: 'Status', isi: (t) => (t.status === 'AKTIF' ? 'Aktif' : 'Dibatalkan') }
	]);

	onMount(async () => {
		daftar.muat();
		try {
			unit = await namaUnit(sesi.punya('unit:baca'));
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galatUnit = `Nama unit gagal dimuat: ${sebab.message}`;
		}
	});
</script>

<svelte:head><title>Transaksi - SIMDIA</title></svelte:head>

<h1>Transaksi</h1>

<form
	class="cari"
	role="search"
	onsubmit={(event) => {
		event.preventDefault();
		kataDicari = cari.trim();
		daftar.muat(1);
	}}
>
	<Isian label="Cari nomor dokumen, jenis, atau barang" name="cari" opsional bind:value={cari} />
	<button type="submit">Cari</button>
</form>

{#if sesi.punya('transaksi:buat')}
	<p><a href="/transaksi/baru">Transaksi baru</a></p>
{/if}

{#if galatUnit}<p role="alert">{galatUnit}</p>{/if}

{#snippet rincian(t: Transaksi)}
	<a href="/transaksi/{t.id}" aria-label="Rincian {t.nomorDokumen}">Rincian</a>
{/snippet}

<Tabel
	judul="Daftar transaksi"
	{kolom}
	data={daftar.data}
	total={daftar.total}
	halaman={daftar.halaman}
	onhalaman={(halaman) => daftar.muat(halaman)}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
	kosong="Belum ada transaksi yang cocok"
	aksi={rincian}
/>

<style>
	.cari {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.5rem;
		max-width: 32rem;
	}

	.cari :global(.isian) {
		flex: 1 1 14rem;
		margin: 0;
	}
</style>

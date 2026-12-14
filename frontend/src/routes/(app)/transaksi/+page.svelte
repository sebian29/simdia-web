<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { onMount } from 'svelte';
	import { rupiah } from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { Daftar, semuaBaris } from '#lib/daftar.svelte.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { tanggalPendek } from '#lib/periode.ts';
	import { LABEL_JENIS } from '#lib/transaksi.ts';
	import { namaUnit } from '#lib/unit.ts';

	type Transaksi = components['schemas']['Transaksi'];

	const daftar = new Daftar<Transaksi>(() =>
		semuaBaris((query) => ambil(api.GET('/api/transaksi', { params: { query } })))
	);
	let unit = $state.raw<(id: string) => string>((id) => id);
	let galatUnit = $state('');

	let kolom = $derived<Kolom<Transaksi>[]>([
		{ judul: 'Tanggal', saring: 'tanggal', isi: (t) => t.tanggal, tampil: (t) => tanggalPendek(t.tanggal) },
		{ judul: 'Nomor dokumen', isi: (t) => t.nomorDokumen },
		{ judul: 'Jenis', saring: 'pilihan', isi: (t) => LABEL_JENIS[t.jenis] },
		{
			judul: 'Unit',
			saring: 'pilihan',
			isi: (t) =>
				t.unitTujuanId ? `${unit(t.unitId)} ke ${unit(t.unitTujuanId)}` : unit(t.unitId)
		},
		{ judul: 'Total', isi: (t) => rupiah(t.total), angka: (t) => Number(t.total) },
		{
			judul: 'Status',
			saring: 'pilihan',
			isi: (t) => (t.status === 'AKTIF' ? 'Aktif' : 'Dibatalkan'),
			nada: (t) => (t.status === 'AKTIF' ? 'baik' : 'buruk')
		}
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

<svelte:head><title>Transaksi - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Transaksi">
	{#snippet aksi()}
		{#if sesi.punya('transaksi:buat')}
			<a class="tombol utama" href={ke('/transaksi/baru')}>Transaksi baru</a>
		{/if}
	{/snippet}
</KepalaHalaman>

{#if galatUnit}<p role="alert">{galatUnit}</p>{/if}

{#snippet rincian(t: Transaksi)}
	<a href={ke(`/transaksi/${t.id}`)} aria-label="Rincian {t.nomorDokumen}">Rincian</a>
{/snippet}

<Tabel
	judul="Daftar transaksi"
	labelCari="Cari nomor dokumen, jenis, atau barang"
	cariTambahan={(t) => t.item.map((i) => i.barangNama).join(' ')}
	{kolom}
	data={daftar.data}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
	kosong="Belum ada transaksi yang cocok"
	aksi={rincian}
/>

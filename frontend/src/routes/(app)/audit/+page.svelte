<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { onMount } from 'svelte';
	import { ambil, api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { Daftar, semuaBaris } from '#lib/daftar.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';

	type Audit = components['schemas']['Audit'];

	const daftar = new Daftar<Audit>(() =>
		semuaBaris((query) => ambil(api.GET('/api/audit', { params: { query } })))
	);

	let dipilih = $state<Audit | null>(null);

	const waktu = (a: Audit) =>
		new Date(a.waktu).toLocaleString('id-ID', {
			dateStyle: 'medium',
			timeStyle: 'medium',
			// Sama dengan zona waktu saringan tanggal di server.
			timeZone: 'Asia/Jakarta'
		});

	const kolom: Kolom<Audit>[] = [
		{
			judul: 'Waktu (WIB)',
			isi: waktu,
			saring: 'tanggal',
			// Sama dengan zona waktu yang ditampilkan.
			tanggal: (a) => new Date(a.waktu).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
		},
		{ judul: 'Pelaku', saring: 'pilihan', isi: (a) => a.pelaku },
		{ judul: 'Aksi', saring: 'pilihan', isi: (a) => a.aksi },
		{
			judul: 'Objek',
			isi: (a) => [a.objek, a.objekId].filter(Boolean).join(' '),
			// Awal id cukup untuk membedakan baris; lengkapnya ada di dialog dan ekspor.
			tampil: (a) => [a.objek, a.objekId?.slice(0, 8)].filter(Boolean).join(' ')
		},
		{ judul: 'Alamat IP', isi: (a) => a.ip }
	];

	const nilai = (isi: Audit['sebelum']) => (isi ? JSON.stringify(isi, null, 2) : '-');

	onMount(() => {
		daftar.muat();
	});
</script>

<svelte:head><title>Log audit - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Log audit" />

<Tabel
	judul="Catatan audit"
	{kolom}
	data={daftar.data}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
	kosong="Tidak ada catatan yang cocok"
>
	{#snippet aksi(catatan)}
		<button
			type="button"
			aria-label="Rincian {catatan.aksi} {waktu(catatan)}"
			onclick={() => (dipilih = catatan)}
		>
			Rincian
		</button>
	{/snippet}
</Tabel>

<Dialog
	judul={dipilih ? `${dipilih.aksi}, ${waktu(dipilih)}` : ''}
	terbuka={dipilih !== null}
	ontutup={() => (dipilih = null)}
>
	{#if dipilih}
		<p>Pelaku: {dipilih.pelaku}</p>
		<p>Objek: {[dipilih.objek, dipilih.objekId].filter(Boolean).join(' ') || '-'}</p>
		<h3>Sebelum</h3>
		<pre>{nilai(dipilih.sebelum)}</pre>
		<h3>Sesudah</h3>
		<pre>{nilai(dipilih.sesudah)}</pre>
	{/if}
</Dialog>

<style>
	h3 {
		margin: 0.75rem 0 0.25rem;
		font-size: 1rem;
	}

	pre {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>

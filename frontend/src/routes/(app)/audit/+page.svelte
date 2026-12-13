<script lang="ts">
	import { onMount } from 'svelte';
	import { ambil, api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { Daftar } from '#lib/daftar.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';

	type Audit = components['schemas']['Audit'];

	let saringan = $state({ dari: '', sampai: '', pelaku: '', aksi: '' });
	// Saringan baru berlaku setelah "Terapkan", juga saat pindah halaman.
	let diterapkan = { ...saringan };

	const daftar = new Daftar<Audit>((halaman) => {
		const terisi = Object.fromEntries(Object.entries(diterapkan).filter(([, isi]) => isi));
		return ambil(api.GET('/api/audit', { params: { query: { ...terisi, halaman } } }));
	});

	let dipilih = $state<Audit | null>(null);

	const waktu = (a: Audit) =>
		new Date(a.waktu).toLocaleString('id-ID', {
			dateStyle: 'medium',
			timeStyle: 'medium',
			// Sama dengan zona waktu saringan tanggal di server.
			timeZone: 'Asia/Jakarta'
		});

	const kolom: Kolom<Audit>[] = [
		{ judul: 'Waktu (WIB)', isi: waktu },
		{ judul: 'Pelaku', isi: (a) => a.pelaku },
		{ judul: 'Aksi', isi: (a) => a.aksi },
		{ judul: 'Objek', isi: (a) => [a.objek, a.objekId].filter(Boolean).join(' ') },
		{ judul: 'Alamat IP', isi: (a) => a.ip }
	];

	const nilai = (isi: Audit['sebelum']) => (isi ? JSON.stringify(isi, null, 2) : '-');

	onMount(() => {
		daftar.muat();
	});
</script>

<svelte:head><title>Log audit - SIMDIA</title></svelte:head>

<h1>Log audit</h1>

<form
	role="search"
	onsubmit={(event) => {
		event.preventDefault();
		diterapkan = { ...saringan };
		daftar.muat(1);
	}}
>
	<Isian label="Dari tanggal" name="dari" type="date" opsional bind:value={saringan.dari} />
	<Isian label="Sampai tanggal" name="sampai" type="date" opsional bind:value={saringan.sampai} />
	<Isian label="Pelaku" name="pelaku" opsional bind:value={saringan.pelaku} />
	<Isian label="Kode aksi" name="aksi" opsional bind:value={saringan.aksi} />
	<button type="submit">Terapkan</button>
</form>

<Tabel
	judul="Catatan audit"
	{kolom}
	data={daftar.data}
	total={daftar.total}
	halaman={daftar.halaman}
	onhalaman={(halaman) => daftar.muat(halaman)}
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
		<h3>Sebelum</h3>
		<pre>{nilai(dipilih.sebelum)}</pre>
		<h3>Sesudah</h3>
		<pre>{nilai(dipilih.sesudah)}</pre>
	{/if}
</Dialog>

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.75rem;
	}

	form :global(.isian) {
		flex: 1 1 10rem;
		max-width: 16rem;
		margin: 0;
	}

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

<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { cekWajib } from '#lib/validasi.ts';

	type Satuan = components['schemas']['SatuanBarang'];

	let daftar = $state.raw<Satuan[] | null>(null);
	let galat = $state('');
	let pesan = $state('');
	let kelola = $derived(sesi.punya('kodefikasi:kelola'));
	/** `id` null untuk satuan baru; seluruhnya null bila dialog tertutup. */
	let isian = $state<{ id: string | null; nama: string; aktif: boolean } | null>(null);

	const kolom: Kolom<Satuan>[] = [
		{ judul: 'Nama satuan', isi: (s) => s.nama },
		{
			judul: 'Status',
			saring: 'pilihan',
			isi: (s) => (s.aktif ? 'Aktif' : 'Nonaktif'),
			nada: (s) => (s.aktif ? 'baik' : 'netral')
		}
	];

	async function muat() {
		galat = '';
		try {
			daftar = await ambil(api.GET('/api/satuan'));
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = sebab.message;
		}
	}

	onMount(() => {
		muat();
	});

	const tutup = () => (isian = null);

	async function simpan() {
		const ini = isian!;
		const { id, nama, aktif } = ini;
		const hasil = await ambil(
			id
				? api.PATCH('/api/satuan/{id}', { params: { path: { id } }, body: { nama, aktif } })
				: api.POST('/api/satuan', { body: { nama } })
		);
		pesan = `Satuan ${hasil.nama} disimpan`;
		await muat();
		if (isian === ini) tutup();
	}
</script>

<svelte:head><title>Satuan barang - {identitas.nama}</title></svelte:head>

<KepalaHalaman
	judul="Satuan barang"
	uraian="Daftar baku satuan yang bisa dipilih saat mencatat barang."
>
	{#snippet aksi()}
		{#if kelola}
			<button type="button" class="utama" onclick={() => (isian = { id: null, nama: '', aktif: true })}>
				Tambah satuan
			</button>
		{/if}
	{/snippet}
</KepalaHalaman>

<p role="status">{pesan}</p>

{#snippet ubah(s: Satuan)}
	<button type="button" aria-label="Ubah satuan {s.nama}" onclick={() => (isian = { ...s })}>
		Ubah
	</button>
{/snippet}

<Tabel
	judul="Daftar satuan"
	labelCari="Cari satuan"
	{kolom}
	data={daftar}
	memuat={!daftar && !galat}
	{galat}
	onulang={muat}
	kosong="Belum ada satuan"
	aksi={kelola ? ubah : undefined}
/>

<Dialog judul={isian?.id ? 'Ubah satuan' : 'Tambah satuan'} terbuka={isian !== null} ontutup={tutup}>
	{#if isian}
		<Formulir
			periksa={() => ({ nama: cekWajib(isian?.nama ?? '') })}
			onkirim={simpan}
			onbatal={tutup}
		>
			{#snippet children(errors)}
				{#if isian}
					<Isian label="Nama satuan" name="nama" bind:value={isian.nama} galat={errors.nama} />
					{#if isian.id}
						<label class="centang">
							<input type="checkbox" bind:checked={isian.aktif} />
							Aktif
						</label>
					{/if}
				{/if}
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

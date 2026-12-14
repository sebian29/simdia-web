<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { Daftar, semuaBaris } from '#lib/daftar.svelte.ts';
	import Dialog from '#lib/komponen/Dialog.svelte';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { cekWajib } from '#lib/validasi.ts';

	type Peran = components['schemas']['Peran'];
	type Hak = components['schemas']['Hak'];

	const daftar = new Daftar<Peran>(() =>
		semuaBaris((query) => ambil(api.GET('/api/peran', { params: { query } })))
	);
	let semuaHak = $state<Hak[]>([]);
	let galatHak = $state('');

	/** `id` null untuk peran baru; seluruhnya null bila dialog tertutup. */
	let isian = $state<{ id: string | null; kode: string; nama: string; hak: Hak[] } | null>(null);

	const kolom: Kolom<Peran>[] = [
		{ judul: 'Kode', isi: (p) => p.kode },
		{ judul: 'Nama', isi: (p) => p.nama },
		{ judul: 'Hak', isi: (p) => p.hak.join(', ') || '-', butir: (p) => p.hak }
	];

	onMount(async () => {
		daftar.muat();
		try {
			semuaHak = await ambil(api.GET('/api/hak'));
		} catch (galat) {
			if (!(galat instanceof GalatApi)) throw galat;
			galatHak = `Daftar hak gagal dimuat: ${galat.message}. Muat ulang halaman.`;
		}
	});

	const tutup = () => (isian = null);

	async function simpan() {
		const ini = isian!;
		const { id, kode, nama, hak } = ini;
		const body = { kode, nama, hak };
		await ambil(
			id
				? api.PUT('/api/peran/{id}', { params: { path: { id } }, body })
				: api.POST('/api/peran', { body })
		);
		// Peran yang diubah mungkin milik akun ini.
		await sesi.muat();
		await daftar.muat();
		if (isian === ini) tutup();
	}
</script>

<svelte:head><title>Peran - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Peran" uraian="Kumpulan hak yang diberikan ke akun per unit kerja.">
	{#snippet aksi()}
		<button
			type="button"
			class="utama"
			onclick={() => (isian = { id: null, kode: '', nama: '', hak: [] })}
		>
			Tambah peran
		</button>
	{/snippet}
</KepalaHalaman>

<p role="alert">{galatHak}</p>

<Tabel
	judul="Daftar peran"
	{kolom}
	data={daftar.data}
	memuat={daftar.memuat}
	galat={daftar.galat}
	onulang={() => daftar.muat()}
>
	{#snippet aksi(peran)}
		<button
			type="button"
			aria-label="Ubah {peran.nama}"
			onclick={() => (isian = { ...peran, hak: [...peran.hak] })}
		>
			Ubah
		</button>
	{/snippet}
</Tabel>

<Dialog
	judul={isian?.id ? 'Ubah peran' : 'Tambah peran'}
	terbuka={isian !== null}
	ontutup={tutup}
>
	{#if isian}
		<Formulir
			periksa={() => ({
				kode: cekWajib(isian?.kode ?? ''),
				nama: cekWajib(isian?.nama ?? '')
			})}
			onkirim={simpan}
			onbatal={tutup}
		>
			{#snippet children(errors)}
				{#if isian}
					<Isian
						label="Kode"
						name="kode"
						petunjuk="Huruf besar, angka, dan garis bawah"
						bind:value={isian.kode}
						galat={errors.kode}
					/>
					<Isian label="Nama" name="nama" bind:value={isian.nama} galat={errors.nama} />
					<fieldset>
						<legend>Hak</legend>
						{#each semuaHak as hak (hak)}
							<label>
								<input type="checkbox" value={hak} bind:group={isian.hak} />
								{hak}
							</label>
						{/each}
					</fieldset>
				{/if}
			{/snippet}
		</Formulir>
	{/if}
</Dialog>

<style>
	[role='alert'] {
		color: var(--bahaya);
	}

	fieldset {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
		border: 1px solid var(--garis);
	}

	label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2rem;
		cursor: pointer;
	}
</style>

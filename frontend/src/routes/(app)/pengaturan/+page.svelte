<script lang="ts">
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { siapkanCsrf } from '#lib/auth.svelte.ts';
	import { kecilkan } from '#lib/gambar.ts';
	import { identitas } from '#lib/identitas.svelte.ts';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';

	type Identitas = components['schemas']['Identitas'];
	type KunciGambar = 'logoSitus' | 'logoLaporan' | 'latarMasuk';

	const GAMBAR: {
		kunci: KunciGambar;
		label: string;
		petunjuk: string;
		sisi: number;
		tipe: 'image/png' | 'image/jpeg';
	}[] = [
		{
			kunci: 'logoSitus',
			label: 'Logo situs',
			petunjuk: 'Tampil di halaman masuk, menu samping, dan ikon tab peramban.',
			sisi: 256,
			tipe: 'image/png'
		},
		{
			kunci: 'logoLaporan',
			label: 'Logo laporan',
			petunjuk: 'Tampil di kepala laporan pada layar, cetakan, dan PDF. Excel tidak memuat logo.',
			sisi: 256,
			tipe: 'image/png'
		},
		{
			kunci: 'latarMasuk',
			label: 'Gambar latar halaman masuk',
			petunjuk: 'Digelapkan otomatis supaya tulisan di atasnya terbaca.',
			sisi: 1600,
			tipe: 'image/jpeg'
		}
	];

	let isian = $state<Identitas | null>(null);
	let errors = $state<Record<string, string>>({});
	let galat = $state('');
	let pesan = $state('');
	let menyimpan = $state(false);

	async function muat() {
		galat = '';
		await identitas.muat();
		if (identitas.isi) isian = { ...identitas.isi };
		else galat = 'Identitas gagal dimuat';
	}

	onMount(muat);

	async function pilih(
		g: (typeof GAMBAR)[number],
		event: Event & { currentTarget: HTMLInputElement }
	) {
		const masukan = event.currentTarget;
		const berkas = masukan.files?.[0];
		masukan.value = '';
		if (!berkas) return;
		pesan = '';
		delete errors[g.kunci];
		if (berkas.size > 5 * 1024 * 1024) {
			errors[g.kunci] = 'Ukuran berkas paling besar 5 MB';
			return;
		}
		try {
			isian![g.kunci] = await kecilkan(berkas, g.sisi, g.tipe);
		} catch {
			errors[g.kunci] = 'Berkas itu bukan gambar yang bisa dibaca';
		}
	}

	async function simpan(event: SubmitEvent) {
		event.preventDefault();
		menyimpan = true;
		galat = pesan = '';
		errors = {};
		try {
			await siapkanCsrf();
			identitas.isi = await ambil(api.PUT('/api/identitas', { body: isian! }));
			isian = { ...identitas.isi };
			pesan = 'Pengaturan disimpan';
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			errors = sebab.errors;
			galat = sebab.message;
		} finally {
			menyimpan = false;
		}
	}
</script>

<svelte:head><title>Pengaturan - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Pengaturan" uraian="Nama, logo, dan keterangan yang dipakai aplikasi dan laporan." />

<p role="alert">{galat}</p>
<p role="status">{pesan}</p>

{#if isian}
	<form novalidate onsubmit={simpan}>
		<section class="kartu">
			<h2>Identitas</h2>
			<Isian
				label="Nama aplikasi"
				name="namaAplikasi"
				bind:value={isian.namaAplikasi}
				galat={errors.namaAplikasi}
			/>
			<div class="isian">
				<label for="keterangan">Penjelasan di halaman masuk</label>
				<textarea id="keterangan" rows="3" maxlength="400" bind:value={isian.keterangan}></textarea>
				{#if errors.keterangan}<p class="galat">{errors.keterangan}</p>{/if}
			</div>
			<Isian label="Provinsi" name="provinsi" opsional bind:value={isian.provinsi} galat={errors.provinsi} />
			<Isian
				label="Kabupaten atau kota"
				name="kabupatenKota"
				opsional
				bind:value={isian.kabupatenKota}
				galat={errors.kabupatenKota}
			/>
			<Isian
				label="Tempat tanda tangan laporan"
				name="tempat"
				opsional
				bind:value={isian.tempat}
				galat={errors.tempat}
			/>
		</section>

		<section class="kartu">
			<h2>Logo dan gambar</h2>
			{#each GAMBAR as g (g.kunci)}
				<div class="gambar">
					<div class="pratinjau" class:lebar={g.kunci === 'latarMasuk'}>
						{#if isian[g.kunci]}
							<img src={isian[g.kunci]} alt="Pratinjau {g.label.toLowerCase()}" />
						{:else}
							<span>Belum ada</span>
						{/if}
					</div>
					<div>
						<label for={g.kunci}>{g.label}</label>
						<p id="{g.kunci}-petunjuk">{g.petunjuk}</p>
						<input
							id={g.kunci}
							type="file"
							accept="image/png,image/jpeg,image/webp"
							aria-describedby="{g.kunci}-petunjuk"
							onchange={(e) => pilih(g, e)}
						/>
						{#if isian[g.kunci]}
							<button type="button" onclick={() => (isian![g.kunci] = null)}>
								Hapus {g.label.toLowerCase()}
							</button>
						{/if}
						{#if errors[g.kunci]}<p class="galat">{errors[g.kunci]}</p>{/if}
					</div>
				</div>
			{/each}
		</section>

		<button type="submit" class="utama" disabled={menyimpan}>
			{menyimpan ? 'Menyimpan...' : 'Simpan pengaturan'}
		</button>
	</form>
{:else if galat}
	<button type="button" onclick={muat}>Coba lagi</button>
{:else}
	<p role="status">Memuat pengaturan...</p>
{/if}

<style>
	form {
		max-width: 46rem;
	}

	section {
		margin-bottom: 1rem;
		padding: 1.25rem;
	}

	h2 {
		margin-top: 0;
		font-size: 1rem;
	}

	label {
		display: block;
		font-weight: 600;
	}

	.isian {
		margin-bottom: 1rem;
	}

	textarea {
		width: 100%;
		padding: 0.5rem 0.75rem;
		font: inherit;
		color: inherit;
		background: var(--permukaan);
		border: 1px solid var(--teks-redup);
		border-radius: var(--radius);
		resize: vertical;
	}

	.gambar {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		padding: 1rem 0;
		border-top: 1px solid var(--garis);
	}

	.gambar > div:last-child {
		flex: 1 1 16rem;
		min-width: 0;
	}

	.gambar p {
		margin: 0.25rem 0 0.5rem;
		font-size: 0.875rem;
		color: var(--teks-redup);
	}

	.gambar .galat,
	.galat {
		color: var(--bahaya);
	}

	input[type='file'] {
		display: block;
		max-width: 100%;
		min-height: 2.75rem;
		margin-bottom: 0.5rem;
	}

	.pratinjau {
		display: grid;
		place-items: center;
		width: 6rem;
		height: 6rem;
		overflow: hidden;
		font-size: 0.8125rem;
		color: var(--teks-redup);
		background: var(--latar);
		border: 1px solid var(--garis);
		border-radius: var(--radius);
	}

	.lebar {
		width: 10rem;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
</style>

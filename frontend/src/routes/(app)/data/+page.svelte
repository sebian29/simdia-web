<script lang="ts">
	import { onMount } from 'svelte';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { keExcel } from '#lib/ekspor.ts';
	import { identitas } from '#lib/identitas.svelte.ts';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';
	import {
		bacaXlsx,
		KOLOM_BARANG,
		KOLOM_UNIT,
		NAMA_PEKERJAAN,
		type JenisPekerjaan
	} from '#lib/lembarData.ts';
	import { pekerjaan } from '#lib/pekerjaan.svelte.ts';
	import { pisahRiwayat } from '#lib/riwayat.ts';

	type Skema = components['schemas'];
	type Proses = Skema['Pekerjaan'];

	const DATA = [
		{
			kode: 'BARANG',
			judul: 'Barang persediaan',
			uraian:
				'Kolom: kode barang, NUSP, nama, satuan dasar, konversi (misalnya box=12; dus=144). NUSP kosong menambah barang baru.',
			kolom: KOLOM_BARANG,
			baca: 'barang:baca',
			tulis: 'barang:kelola'
		},
		{
			kode: 'UNIT',
			judul: 'Unit kerja',
			uraian:
				'Kolom: urusan, bidang, OPD, sub, nama unit, lalu nama, jabatan, dan NIP pejabat serta pengurus. Kolom NIP harus berformat teks.',
			kolom: KOLOM_UNIT,
			baca: 'unit:baca',
			tulis: 'unit:kelola'
		}
	] as const;
	type Data = (typeof DATA)[number];

	const STATUS = {
		BERJALAN: { teks: 'Berjalan', nada: 'peringatan' },
		SELESAI: { teks: 'Selesai', nada: 'baik' },
		GAGAL: { teks: 'Gagal', nada: 'buruk' },
		DIBATALKAN: { teks: 'Dibatalkan', nada: 'netral' }
	} as const;

	let galat = $state('');
	let pesan = $state('');
	let sibuk = $state(false);

	const tampil = $derived(DATA.filter((d) => sesi.punya(d.baca)));
	const proses = $derived(pisahRiwayat(pekerjaan.daftar ?? []));

	// Proses yang selesai saat halaman ini terbuka sudah dianggap dilihat.
	$effect(() => {
		if (pekerjaan.belumDilihat) pekerjaan.belumDilihat = 0;
	});
	onMount(() => void pekerjaan.muat());

	async function jalankan(aksi: () => Promise<void>) {
		galat = pesan = '';
		sibuk = true;
		try {
			await aksi();
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = Object.values(sebab.errors ?? {}).join('. ') || sebab.message;
		} finally {
			sibuk = false;
		}
	}

	const ekspor = (d: Data) =>
		jalankan(async () => {
			await pekerjaan.mulai({ jenis: `EKSPOR_${d.kode}` });
			pesan = `Ekspor ${d.judul.toLowerCase()} dimulai. Unduh berkasnya dari daftar proses.`;
		});

	function impor(d: Data, masukan: HTMLInputElement) {
		const berkas = masukan.files?.[0];
		// Berkas yang sama harus bisa dipilih lagi setelah diperbaiki.
		masukan.value = '';
		if (!berkas) return;
		jalankan(async () => {
			let baris: string[][];
			try {
				baris = await bacaXlsx(berkas);
			} catch {
				galat = `${berkas.name} tidak bisa dibaca. Gunakan berkas Excel (.xlsx).`;
				return;
			}
			await pekerjaan.mulai({ jenis: `IMPOR_${d.kode}`, namaBerkas: berkas.name, baris });
			pesan = `Impor ${berkas.name} dimulai. Anda boleh pindah halaman selama proses berjalan.`;
		});
	}

	const templat = (d: Data) =>
		keExcel({
			judul: d.kolom[0],
			berkas: `templat ${d.judul}`,
			kolom: [...d.kolom],
			baris: [],
			polos: true
		});

	const unduh = (p: Proses) =>
		jalankan(async () => {
			const { kolom, baris } = await ambil(
				api.GET('/api/pekerjaan/{id}/hasil', { params: { path: { id: p.id } } })
			);
			await keExcel({
				judul: NAMA_PEKERJAAN[p.jenis],
				berkas: `${NAMA_PEKERJAAN[p.jenis]} ${p.dibuat.slice(0, 10)}`,
				kolom,
				baris,
				polos: true
			});
		});

	const persen = (p: Proses) =>
		p.total ? Math.round((p.diproses / p.total) * 100) : p.status === 'SELESAI' ? 100 : 0;
	const impornya = (j: JenisPekerjaan) => j.startsWith('IMPOR');
	const waktu = (iso: string) =>
		new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head><title>Ekspor dan impor - {identitas.nama}</title></svelte:head>

<KepalaHalaman
	judul="Ekspor dan impor"
	uraian="Memindahkan data lewat berkas Excel. Prosesnya berjalan di latar belakang."
/>

<p role="alert">{galat}</p>
<p role="status">{pesan}</p>

<div class="pilihan">
	{#each tampil as d (d.kode)}
		<section class="kartu" aria-labelledby="judul-{d.kode}">
			<h2 id="judul-{d.kode}">{d.judul}</h2>
			<p>{d.uraian}</p>
			<div class="tombol">
				<button type="button" class="utama" disabled={sibuk} onclick={() => ekspor(d)}>
					Ekspor {d.judul.toLowerCase()}
				</button>
				{#if sesi.punya(d.tulis)}
					<label class="tombol-berkas">
						Impor {d.judul.toLowerCase()}
						<input
							type="file"
							accept=".xlsx"
							disabled={sibuk}
							onchange={(e) => impor(d, e.currentTarget)}
						/>
					</label>
					<button type="button" onclick={() => templat(d)}>Unduh templat</button>
				{/if}
			</div>
		</section>
	{/each}
</div>

<h2>Status proses</h2>
{#if pekerjaan.galat}
	<p role="alert">{pekerjaan.galat}</p>
	<button type="button" onclick={() => pekerjaan.muat()}>Coba lagi</button>
{:else if pekerjaan.daftar === null}
	<p role="status">Memuat proses...</p>
{:else if !pekerjaan.daftar.length}
	<p class="kosong">Belum ada proses. Mulai ekspor atau impor dari kartu di atas.</p>
{:else}
	<ul class="proses">
		{#each proses.utama as p (p.id)}
			<li class="kartu">
				<div class="atas">
					<div>
						<h3>{NAMA_PEKERJAAN[p.jenis]}</h3>
						<p class="redup">{[p.namaBerkas, waktu(p.dibuat)].filter(Boolean).join(', ')}</p>
					</div>
					<span class="lencana {STATUS[p.status].nada}">{STATUS[p.status].teks}</span>
				</div>

				<div class="kemajuan">
					<progress
						max="100"
						value={persen(p)}
						aria-label="Kemajuan {NAMA_PEKERJAAN[p.jenis]} {waktu(p.dibuat)}"
					></progress>
					<strong>{persen(p)}%</strong>
				</div>
				<p class="angka">
					<span>{p.diproses} dari {p.total} baris</span>
					{#if impornya(p.jenis)}
						<span>{p.baru} baru</span>
						<span>{p.diubah} diubah</span>
						<span class:salah={p.gagal}>{p.gagal} gagal</span>
					{/if}
				</p>
				{#if p.pesan}<p class="redup">{p.pesan}</p>{/if}

				{#if p.galat.length}
					<details>
						<summary>Baris yang gagal ({p.gagal})</summary>
						<ul>
							{#each p.galat as g (g.baris)}<li>Baris {g.baris}: {g.pesan}</li>{/each}
						</ul>
						{#if p.gagal > p.galat.length}<p>Hanya {p.galat.length} pertama yang dicatat.</p>{/if}
					</details>
				{/if}

				{#if p.status === 'BERJALAN'}
					<button type="button" class="bahaya" onclick={() => jalankan(() => pekerjaan.batalkan(p.id))}>
						Batalkan
					</button>
				{:else if p.status === 'SELESAI' && !impornya(p.jenis)}
					<button type="button" onclick={() => unduh(p)}>Unduh Excel</button>
				{/if}
			</li>
		{/each}
	</ul>
	{#if proses.riwayat.length}
		<details class="riwayat">
			<summary>Riwayat sebelumnya ({proses.riwayat.length})</summary>
			<ul>
				{#each proses.riwayat as p (p.id)}
					<li>
						<div>
							<strong>{NAMA_PEKERJAAN[p.jenis]}</strong>
							<span class="redup">
								{[p.namaBerkas, waktu(p.dibuat)].filter(Boolean).join(', ')}
							</span>
							<span class="redup">
								{impornya(p.jenis)
									? `${p.baru} baru, ${p.diubah} diubah, ${p.gagal} gagal`
									: `${p.diproses} baris`}
							</span>
						</div>
						<span class="lencana {STATUS[p.status].nada}">{STATUS[p.status].teks}</span>
						{#if p.status === 'SELESAI' && !impornya(p.jenis)}
							<button type="button" onclick={() => unduh(p)}>
								Unduh<span class="tersembunyi">
									{NAMA_PEKERJAAN[p.jenis]} {waktu(p.dibuat)}</span
								>
							</button>
						{/if}
						{#if p.galat.length}
							<details class="galat">
								<summary>Baris yang gagal ({p.gagal})</summary>
								<ul>
									{#each p.galat as g (g.baris)}<li>Baris {g.baris}: {g.pesan}</li>{/each}
								</ul>
							</details>
						{/if}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
{/if}

<style>
	.pilihan {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(22rem, 100%), 1fr));
		gap: 1rem;
		margin-bottom: 1.5rem;
	}

	.kartu h2,
	h3 {
		margin: 0 0 0.25rem;
	}

	h3 {
		font-size: 1rem;
	}

	.kartu p {
		margin: 0 0 0.75rem;
	}

	.tombol {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	/* Masukan berkas disamarkan jadi tombol, tetap bisa difokus dengan papan ketik. */
	.tombol-berkas {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0 1rem;
		font-weight: 500;
		border: 1px solid var(--garis);
		border-radius: var(--radius);
		cursor: pointer;
	}

	.tombol-berkas:hover {
		background: var(--utama-latar);
		border-color: var(--utama);
	}

	.tombol-berkas:focus-within {
		outline: 3px solid var(--utama);
		outline-offset: 2px;
	}

	.tombol-berkas input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	.proses {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.atas {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 0.75rem;
	}

	.atas > div {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.kemajuan {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.25rem;
		font-variant-numeric: tabular-nums;
	}

	progress {
		flex: 1;
		height: 0.625rem;
		accent-color: var(--utama);
	}

	.angka {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
	}

	.redup {
		color: var(--teks-redup);
	}

	.salah {
		color: var(--bahaya);
		font-weight: 600;
	}

	details {
		margin-bottom: 0.75rem;
	}

	summary {
		min-height: 2.75rem;
		align-content: center;
		cursor: pointer;
	}

	details ul {
		max-height: 14rem;
		overflow-y: auto;
	}

	.riwayat {
		margin-top: 0.75rem;
	}

	.riwayat > ul {
		max-height: 24rem;
		overflow-y: auto;
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		background: var(--permukaan);
	}

	.riwayat > ul > li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
		padding: 0.5rem 0.75rem;
	}

	.riwayat > ul > li + li {
		border-top: 1px solid var(--garis);
	}

	.riwayat > ul > li > div {
		display: flex;
		flex: 1 1 14rem;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.galat {
		flex-basis: 100%;
		margin: 0;
	}

	.tersembunyi {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>

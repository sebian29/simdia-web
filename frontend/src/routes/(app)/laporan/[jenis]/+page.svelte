<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { semuaBaris } from '#lib/daftar.svelte.ts';
	import Formulir from '#lib/komponen/Formulir.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaLaporan from '#lib/komponen/KepalaLaporan.svelte';
	import {
		jumlahKolom,
		JUDUL_LAPORAN,
		tulisSel,
		uangKolom,
		type JenisLaporan
	} from '#lib/laporan.ts';
	import { NAMA_SEMESTER, rentangSemester, semesterDari } from '#lib/periode.ts';
	import { hariIni } from '#lib/transaksi.ts';
	import { cekWajib } from '#lib/validasi.ts';

	type Skema = components['schemas'];

	const sekarang = semesterDari(hariIni());
	let isi = $state({
		unitId: '',
		barangId: '',
		tahun: String(sekarang.tahun),
		periode: String(sekarang.semester),
		dari: `${sekarang.tahun}-01-01`,
		sampai: hariIni()
	});

	let jenis = $derived(page.params.jenis as JenisLaporan);
	let judul = $derived(Object.hasOwn(JUDUL_LAPORAN, jenis) ? JUDUL_LAPORAN[jenis] : null);
	let kartu = $derived(jenis === 'kartu-barang');

	let unit = $state.raw<Skema['Unit'][]>([]);
	let barang = $state.raw<Skema['Barang'][]>([]);
	let galat = $state('');
	/** Laporan yang tampil beserta permintaannya, supaya ekspor sama dengan yang dilihat. */
	let hasil = $state.raw<{
		jenis: JenisLaporan;
		query: { unitId: string; barangId?: string; dari: string; sampai: string };
		tabel: Skema['TabelLaporan'];
	} | null>(null);
	let pesanEkspor = $state('');

	let tampil = $derived(hasil?.jenis === jenis ? hasil : null);

	async function muatPilihan() {
		galat = '';
		try {
			unit = await ambil(api.GET('/api/unit'));
			const sendiri = sesi.saya?.peran[0]?.unitId;
			isi.unitId = (unit.find((u) => u.id === sendiri) ?? unit[0])?.id ?? '';
			if (sesi.punya('barang:baca')) {
				barang = await semuaBaris((query) =>
					ambil(api.GET('/api/barang', { params: { query } }))
				);
			}
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = `Data pilihan gagal dimuat: ${sebab.message}`;
		}
	}

	onMount(muatPilihan);

	function rentang() {
		const tahun = Number(isi.tahun);
		if (isi.periode === 'rentang') return { dari: isi.dari, sampai: isi.sampai };
		if (isi.periode === 'tahun') return { dari: `${tahun}-01-01`, sampai: `${tahun}-12-31` };
		return rentangSemester(tahun, isi.periode === '1' ? 1 : 2);
	}

	async function tampilkan() {
		pesanEkspor = '';
		hasil = null;
		const diminta = jenis;
		const query = { unitId: isi.unitId, barangId: kartu ? isi.barangId : undefined, ...rentang() };
		// Tanpa `format` balasannya JSON; kontrak juga memuat bentuk biner untuk ekspor.
		const tabel = (await ambil(
			api.GET('/api/laporan/{jenis}', { params: { path: { jenis: diminta }, query } })
		)) as Skema['TabelLaporan'];
		hasil = { jenis: diminta, query, tabel };
	}

	async function unduh(format: 'pdf' | 'xlsx') {
		pesanEkspor = '';
		try {
			const berkas = (await ambil(
				api.GET('/api/laporan/{jenis}', {
					params: { path: { jenis: tampil!.jenis }, query: { ...tampil!.query, format } },
					parseAs: 'blob'
				})
			)) as unknown as Blob;
			const tautan = document.createElement('a');
			tautan.href = URL.createObjectURL(berkas);
			tautan.download = `${tampil!.jenis}-${tampil!.query.dari}-${tampil!.query.sampai}.${format}`;
			tautan.click();
			URL.revokeObjectURL(tautan.href);
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			pesanEkspor = sebab.message;
		}
	}

	const angka = (kolom: string) => uangKolom(kolom) || jumlahKolom(kolom);
</script>

<svelte:head><title>{judul ?? 'Laporan'} - SIMDIA</title></svelte:head>

<div class="tak-cetak">
	<p><a href="/laporan">Kembali ke daftar laporan</a></p>
	<h1>{judul ?? 'Laporan tidak ditemukan'}</h1>
</div>

{#if judul}
	<div class="tak-cetak saring">
		{#if galat}
			<p role="alert">{galat}</p>
			<button type="button" onclick={muatPilihan}>Coba lagi</button>
		{/if}

		<Formulir
			periksa={() => ({
				unitId: cekWajib(isi.unitId),
				barangId: kartu ? cekWajib(isi.barangId) : null,
				tahun: isi.periode === 'rentang' || /^\d{4}$/.test(isi.tahun) ? null : 'Tahun empat angka'
			})}
			onkirim={tampilkan}
			tombol="Tampilkan"
		>
			{#snippet children(errors)}
				<Isian label="Unit kerja" name="unitId" bind:value={isi.unitId} galat={errors.unitId}>
					{#each unit as u (u.id)}<option value={u.id}>{u.nama}</option>{/each}
				</Isian>
				{#if kartu}
					<Isian label="Barang" name="barangId" bind:value={isi.barangId} galat={errors.barangId}>
						<option value="">Pilih barang</option>
						{#each barang as b (b.id)}<option value={b.id}>{b.nama}</option>{/each}
					</Isian>
				{/if}
				{#if isi.periode !== 'rentang'}
					<Isian
						label="Tahun"
						name="tahun"
						inputmode="numeric"
						bind:value={isi.tahun}
						galat={errors.tahun}
					/>
				{/if}
				<Isian label="Periode" name="periode" bind:value={isi.periode}>
					<option value="1">{NAMA_SEMESTER[1]}</option>
					<option value="2">{NAMA_SEMESTER[2]}</option>
					<option value="tahun">Tahun penuh</option>
					<option value="rentang">Rentang tanggal</option>
				</Isian>
				{#if isi.periode === 'rentang'}
					<Isian
						label="Dari tanggal"
						name="dari"
						type="date"
						bind:value={isi.dari}
						galat={errors.dari}
					/>
					<Isian
						label="Sampai tanggal"
						name="sampai"
						type="date"
						bind:value={isi.sampai}
						galat={errors.sampai}
					/>
				{/if}
			{/snippet}
		</Formulir>
	</div>

	{#if tampil}
		{@const t = tampil.tabel}
		<div class="tak-cetak tindakan">
			<button type="button" class="utama" onclick={() => window.print()}>Cetak</button>
			{#if sesi.punya('laporan:ekspor')}
				<button type="button" onclick={() => unduh('pdf')}>Unduh PDF</button>
				<button type="button" onclick={() => unduh('xlsx')}>Unduh Excel</button>
			{/if}
		</div>
		<p role="status" class="tak-cetak">{pesanEkspor}</p>
		<p class="tak-cetak catatan">
			Susunan kolom belum dicocokkan dengan lampiran Permendagri 47/2021.
		</p>

		<article aria-label={t.judul}>
			<KepalaLaporan judul={t.judul} kepala={t.kepala} />

			{#if !t.baris.length}
				<p>Tidak ada data pada periode ini.</p>
			{:else}
				<!-- Bisa difokus supaya tabel lebar dapat digeser dengan papan ketik. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div class="gulung" role="region" aria-label="Tabel {t.judul}" tabindex="0">
					<table aria-label={t.judul}>
						<thead>
							<tr>
								{#each t.kolom as k (k)}
									<th scope="col" class:angka={angka(k)}>{k}</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each t.baris as baris, n (n)}
								<tr>
									{#each baris as sel, i (i)}
										<td class:angka={angka(t.kolom[i])}>{tulisSel(t.kolom[i], sel)}</td>
									{/each}
								</tr>
							{/each}
						</tbody>
						{#if t.total.length}
							<tfoot>
								<tr>
									{#each t.total as sel, i (i)}
										<td class:angka={angka(t.kolom[i])}>{tulisSel(t.kolom[i], sel)}</td>
									{/each}
								</tr>
							</tfoot>
						{/if}
					</table>
				</div>
			{/if}

			<div class="ttd">
				{#each t.ttd as p, n (n)}
					<div>
						<p>{p.jabatan}</p>
						<p class="nama">{p.nama}</p>
						<p>NIP {p.nip}</p>
					</div>
				{/each}
			</div>
		</article>
	{/if}
{/if}

<style>
	.saring {
		max-width: 32rem;
	}

	.tindakan {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 1.5rem;
	}

	.catatan {
		font-size: 0.875rem;
		color: #595959;
	}

	.gulung {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	th,
	td {
		padding: 0.375rem 0.5rem;
		text-align: left;
		vertical-align: top;
		border: 1px solid #8c8c8c;
	}

	th {
		background: #f2f2f2;
	}

	.angka {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	td.angka {
		white-space: nowrap;
	}

	tfoot td {
		font-weight: 700;
	}

	.ttd {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 2rem;
		margin-top: 2rem;
		break-inside: avoid;
	}

	.ttd > div {
		min-width: 14rem;
		text-align: center;
	}

	.ttd p {
		margin: 0;
	}

	.ttd .nama {
		margin-top: 4.5rem;
		font-weight: 600;
		text-decoration: underline;
	}

	@media print {
		.gulung {
			overflow: visible;
		}

		table {
			font-size: 8pt;
		}

		th,
		td {
			padding: 2pt 3pt;
		}

		td.angka {
			white-space: normal;
		}

		tr {
			break-inside: avoid;
		}

		/* Total hanya sekali di akhir, tidak diulang di tiap halaman. */
		tfoot {
			display: table-row-group;
		}
	}
</style>

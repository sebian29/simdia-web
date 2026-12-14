<script lang="ts">
	import { ke } from '#lib/alamat.ts';
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { rupiah } from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { semuaBaris, UKURAN_HALAMAN } from '#lib/daftar.svelte.ts';
	import type { Lembar } from '#lib/ekspor.ts';
	import Ikon from '#lib/komponen/Ikon.svelte';
	import Isian from '#lib/komponen/Isian.svelte';
	import KepalaLaporan from '#lib/komponen/KepalaLaporan.svelte';
	import MenuEkspor from '#lib/komponen/MenuEkspor.svelte';
	import Paginasi from '#lib/komponen/Paginasi.svelte';
	import {
		INFO_LAPORAN,
		jumlahKolom,
		JUDUL_LAPORAN,
		nilaiSel,
		tulisSel,
		uangKolom,
		type JenisLaporan
	} from '#lib/laporan.ts';
	import { NAMA_SEMESTER, rentangSemester, semesterDari } from '#lib/periode.ts';
	import { potong } from '#lib/tabel.ts';
	import { hariIni } from '#lib/transaksi.ts';

	type Skema = components['schemas'];

	const sekarang = semesterDari(hariIni());
	const TAHUN = Array.from({ length: 6 }, (_, n) => String(sekarang.tahun - n));
	const PERIODE = [
		['1', NAMA_SEMESTER[1]],
		['2', NAMA_SEMESTER[2]],
		['tahun', 'Tahun penuh'],
		['rentang', 'Rentang tanggal']
	];
	const semuaJenis = Object.keys(INFO_LAPORAN) as JenisLaporan[];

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
	let galatPilihan = $state('');
	let galat = $state('');
	let memuat = $state(false);
	/** Laporan yang tampil beserta permintaannya, supaya ekspor sama dengan yang dilihat. */
	let hasil = $state.raw<{
		jenis: JenisLaporan;
		query: { dari: string; sampai: string };
		tabel: Skema['TabelLaporan'];
	} | null>(null);

	let cari = $state('');
	let halaman = $state(1);
	let ukuran = $state(UKURAN_HALAMAN);

	async function muatPilihan() {
		galatPilihan = '';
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
			galatPilihan = `Data pilihan gagal dimuat: ${sebab.message}`;
		}
	}

	onMount(muatPilihan);

	function rentang() {
		const tahun = Number(isi.tahun);
		if (isi.periode === 'rentang') return { dari: isi.dari, sampai: isi.sampai };
		if (isi.periode === 'tahun') return { dari: `${tahun}-01-01`, sampai: `${tahun}-12-31` };
		return rentangSemester(tahun, isi.periode === '1' ? 1 : 2);
	}

	/** null selama isiannya belum lengkap. */
	let permintaan = $derived.by(() => {
		if (!judul || !isi.unitId || (kartu && !isi.barangId)) return null;
		const { dari, sampai } = rentang();
		if (!dari || !sampai) return null;
		return { jenis, unitId: isi.unitId, barangId: kartu ? isi.barangId : undefined, dari, sampai };
	});

	let urutan = 0;

	async function muat(diminta: typeof permintaan) {
		const ini = ++urutan;
		hasil = null;
		galat = '';
		cari = '';
		halaman = 1;
		memuat = diminta !== null;
		if (!diminta) return;
		const { jenis: macam, ...query } = diminta;
		try {
			// Tanpa `format` balasannya JSON; kontrak juga memuat bentuk biner untuk ekspor.
			const tabel = (await ambil(
				api.GET('/api/laporan/{jenis}', { params: { path: { jenis: macam }, query } })
			)) as Skema['TabelLaporan'];
			if (ini === urutan) hasil = { jenis: macam, query, tabel };
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			if (ini === urutan) {
				galat = Object.values(sebab.errors ?? {}).join('. ') || sebab.message;
			}
		} finally {
			if (ini === urutan) memuat = false;
		}
	}

	// Pratinjau mengikuti isian; tidak ada tombol "Tampilkan".
	$effect(() => {
		const diminta = permintaan;
		untrack(() => muat(diminta));
	});

	let baris = $derived(
		(hasil?.tabel.baris ?? []).map((sel, n) => ({ sel, n })).filter(({ sel }) => {
			const kata = cari.trim().toLowerCase();
			return !kata || sel.some((s) => s.toLowerCase().includes(kata));
		})
	);
	let tampil = $derived(potong(baris, halaman, ukuran));
	let terlihat = $derived(new Set(tampil.baris.map((b) => b.n)));

	let ringkasan = $derived(
		(hasil?.tabel.kolom ?? []).flatMap((k, i) => {
			const total = hasil!.tabel.total[i];
			return uangKolom(k) && total
				? [{ label: k.replace(' (Rp)', ''), nilai: rupiah(total) }]
				: [];
		})
	);

	// Berkas selalu memuat seluruh baris, supaya cocok dengan totalnya.
	function lembar(): Lembar {
		const { tabel, query } = hasil!;
		const ubah = (sel: string[]) => sel.map((s, i) => nilaiSel(tabel.kolom[i], s));
		return {
			judul: tabel.judul,
			berkas: `${hasil!.jenis} ${query.dari} ${query.sampai}`,
			kepala: tabel.kepala,
			kolom: tabel.kolom,
			uang: tabel.kolom.map(uangKolom),
			baris: tabel.baris.map(ubah),
			total: ubah(tabel.total),
			ttd: tabel.ttd
		};
	}

	const angka = (kolom: string) => uangKolom(kolom) || jumlahKolom(kolom);
</script>

<svelte:head><title>{judul ?? 'Laporan'} - SIMDIA</title></svelte:head>

<div class="tak-cetak">
	<p class="remah"><a href={ke('/laporan')}>Laporan</a> <span aria-hidden="true">/</span></p>
	<div class="judul">
		<div>
			<h1>{judul ?? 'Laporan tidak ditemukan'}</h1>
			{#if judul}<p>{INFO_LAPORAN[jenis].uraian}</p>{/if}
		</div>
		{#if hasil}
			<div class="tindakan">
				<button type="button" class="utama" onclick={() => window.print()}>
					<Ikon nama="cetak" /> Cetak
				</button>
				{#if sesi.punya('laporan:ekspor')}<MenuEkspor {lembar} />{/if}
			</div>
		{/if}
	</div>

	<nav class="tab" aria-label="Jenis laporan">
		{#each semuaJenis as j (j)}
			<a href={ke(`/laporan/${j}`)} aria-current={j === jenis ? 'page' : undefined}>
				{INFO_LAPORAN[j].singkat}
			</a>
		{/each}
	</nav>
</div>

{#if judul}
	<div class="tak-cetak kartu saring">
		{#if galatPilihan}
			<p role="alert">{galatPilihan}</p>
			<button type="button" onclick={muatPilihan}>Coba lagi</button>
		{/if}

		<Isian label="Unit kerja" name="unitId" bind:value={isi.unitId}>
			{#each unit as u (u.id)}<option value={u.id}>{u.nama}</option>{/each}
		</Isian>
		{#if kartu}
			<Isian label="Barang" name="barangId" bind:value={isi.barangId}>
				<option value="">Pilih barang</option>
				{#each barang as b (b.id)}<option value={b.id}>{b.nama}</option>{/each}
			</Isian>
		{/if}
		<fieldset>
			<legend>Periode</legend>
			<div class="segmen">
				{#each PERIODE as [nilai, label] (nilai)}
					<label class:aktif={isi.periode === nilai}>
						<input type="radio" name="periode" value={nilai} bind:group={isi.periode} />
						{label}
					</label>
				{/each}
			</div>
		</fieldset>
		{#if isi.periode === 'rentang'}
			<Isian label="Dari tanggal" name="dari" type="date" bind:value={isi.dari} />
			<Isian label="Sampai tanggal" name="sampai" type="date" bind:value={isi.sampai} />
		{:else}
			<Isian label="Tahun" name="tahun" bind:value={isi.tahun}>
				{#each TAHUN as t (t)}<option>{t}</option>{/each}
			</Isian>
		{/if}
	</div>

	{#if galat}
		<p role="alert" class="tak-cetak">{galat}</p>
		<button type="button" class="tak-cetak" onclick={() => muat(permintaan)}>Coba lagi</button>
	{:else if memuat}
		<p role="status" class="tak-cetak">Menyusun laporan...</p>
	{:else if !hasil}
		<div class="kosong tak-cetak">
			<Ikon nama="laporan" />
			<p>{kartu ? 'Pilih barang untuk melihat kartunya.' : 'Lengkapi isian untuk melihat laporan.'}</p>
		</div>
	{:else}
		{@const t = hasil.tabel}
		<dl class="ringkasan tak-cetak">
			<div class="kartu">
				<dt>Jumlah baris</dt>
				<dd>{t.baris.length}</dd>
			</div>
			{#each ringkasan as r (r.label)}
				<div class="kartu">
					<dt>Total {r.label.toLowerCase()}</dt>
					<dd>{r.nilai}</dd>
				</div>
			{/each}
		</dl>

		<p class="tak-cetak catatan">
			Susunan kolom belum dicocokkan dengan lampiran Permendagri 47/2021.
		</p>

		<article class="kertas" aria-label={t.judul}>
			<KepalaLaporan judul={t.judul} kepala={t.kepala} />

			{#if !t.baris.length}
				<p>Tidak ada data pada periode ini.</p>
			{:else}
				<div class="alat tak-cetak">
					<input
						type="search"
						aria-label="Cari di laporan"
						placeholder="Cari di laporan"
						bind:value={cari}
						oninput={() => (halaman = 1)}
					/>
					<small>Cetak dan ekspor selalu memuat seluruh baris.</small>
				</div>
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
							{#each t.baris as sel, n (n)}
								<tr class:luar={!terlihat.has(n)}>
									{#each sel as s, i (i)}
										<td class:angka={angka(t.kolom[i])}>{tulisSel(t.kolom[i], s)}</td>
									{/each}
								</tr>
							{/each}
						</tbody>
						{#if t.total.length}
							<tfoot>
								<tr>
									{#each t.total as s, i (i)}
										<td class:angka={angka(t.kolom[i])}>{tulisSel(t.kolom[i], s)}</td>
									{/each}
								</tr>
							</tfoot>
						{/if}
					</table>
				</div>
				<Paginasi
					judul="Baris laporan"
					halaman={tampil.halaman}
					jumlahHalaman={tampil.jumlahHalaman}
					total={baris.length}
					{ukuran}
					onhalaman={(h) => (halaman = h)}
					onukuran={(u) => {
						ukuran = u;
						halaman = 1;
					}}
				/>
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
	.remah {
		display: flex;
		gap: 0.5rem;
		margin: 0 0 0.25rem;
		color: var(--teks-redup);
	}

	.judul {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.75rem;
	}

	h1 {
		margin: 0;
	}

	.judul p {
		margin: 0.25rem 0 0;
		color: var(--teks-redup);
	}

	.tindakan {
		display: flex;
		gap: 0.5rem;
	}

	.tab {
		display: flex;
		gap: 0.25rem;
		margin: 1rem 0;
		overflow-x: auto;
		border-bottom: 1px solid var(--garis);
	}

	.tab a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0 0.875rem;
		color: var(--teks-redup);
		text-decoration: none;
		white-space: nowrap;
		border-bottom: 2px solid transparent;
	}

	.tab a:hover {
		color: var(--teks);
	}

	.tab a[aria-current='page'] {
		font-weight: 600;
		color: var(--utama);
		border-bottom-color: var(--utama);
	}

	.saring {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 1rem;
		margin-bottom: 1rem;
	}

	.saring :global(.isian) {
		flex: 0 1 14rem;
		margin: 0;
	}

	.saring fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
	}

	.saring legend {
		margin-bottom: 0.25rem;
		padding: 0;
	}

	.segmen {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		padding: 0.1875rem;
		background: var(--permukaan-redup);
		border-radius: var(--radius);
	}

	.segmen label {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: 2.375rem;
		padding: 0 0.875rem;
		border-radius: calc(var(--radius) - 0.1875rem);
		cursor: pointer;
	}

	.segmen label.aktif {
		font-weight: 600;
		background: var(--permukaan);
		box-shadow: var(--bayang);
	}

	.segmen label:has(:focus-visible) {
		outline: 3px solid var(--utama);
	}

	.segmen input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.ringkasan {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
		gap: 1rem;
		margin: 0 0 1rem;
	}

	.ringkasan dt {
		color: var(--teks-redup);
	}

	.ringkasan dd {
		margin: 0.25rem 0 0;
		font-size: 1.25rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}

	.catatan {
		color: var(--teks-redup);
	}

	.kosong {
		display: grid;
		justify-items: center;
		gap: 0.5rem;
		padding: 3rem 1rem;
		color: var(--teks-redup);
		border: 1px dashed var(--garis-kuat);
		border-radius: var(--radius-kartu);
	}

	.kertas {
		padding: 1.5rem;
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		box-shadow: var(--bayang);
	}

	.alat {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.75rem;
	}

	.alat small {
		color: var(--teks-redup);
	}

	@media screen {
		tr.luar {
			display: none;
		}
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
		border: 1px solid var(--garis-kuat);
	}

	th {
		background: var(--permukaan-redup);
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
		.kertas {
			padding: 0;
			border: 0;
			box-shadow: none;
		}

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

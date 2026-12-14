<script lang="ts">
	import { identitas } from '#lib/identitas.svelte.ts';
	import { ke } from '#lib/alamat.ts';
	import { onMount } from 'svelte';
	import { dariSen, keSen, rupiah, tulisJumlah } from '#lib/angka.ts';
	import { ambil, api, GalatApi } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { sesi } from '#lib/auth.svelte.ts';
	import { komposisi } from '#lib/komposisi.ts';
	import { tanggalPendek } from '#lib/periode.ts';
	import { semuaBaris } from '#lib/daftar.svelte.ts';
	import Ikon from '#lib/komponen/Ikon.svelte';
	import Tabel, { type Kolom } from '#lib/komponen/Tabel.svelte';
	import { menuUntuk } from '#lib/menu.ts';
	import { LABEL_JENIS } from '#lib/transaksi.ts';
	import { namaUnit } from '#lib/unit.ts';
	import KepalaHalaman from '#lib/komponen/KepalaHalaman.svelte';

	type Skema = components['schemas'];

	const BANYAK = 5;

	let bacaTransaksi = $derived(sesi.punya('transaksi:baca'));
	let menu = $derived(menuUntuk(sesi.saya?.hak ?? []));

	let stok = $state.raw<Skema['Stok'][] | null>(null);
	let terbaru = $state.raw<Skema['Transaksi'][]>([]);
	let unit = $state.raw<(id: string) => string>((id) => id);
	let galat = $state('');
	let jumlahDokumen = $state(0);

	let nilai = $derived((stok ?? []).reduce((a, s) => a + keSen(s.nilai), 0));
	let jenisBarang = $derived(new Set((stok ?? []).map((s) => s.barangId)).size);
	let teratas = $derived([...(stok ?? [])].sort((a, b) => keSen(b.nilai) - keSen(a.nilai)));

	const kolomTransaksi: Kolom<Skema['Transaksi']>[] = [
		{ judul: 'Tanggal', isi: (t) => t.tanggal, tampil: (t) => tanggalPendek(t.tanggal) },
		{ judul: 'Dokumen', isi: (t) => t.nomorDokumen, tautan: (t) => `/transaksi/${t.id}` },
		{
			judul: 'Jenis',
			isi: (t) => `${LABEL_JENIS[t.jenis]}${t.status === 'BATAL' ? ' (dibatalkan)' : ''}`
		},
		{ judul: 'Total', isi: (t) => rupiah(t.total), angka: (t) => Number(t.total) }
	];

	let kolomStok = $derived<Kolom<Skema['Stok']>[]>([
		{ judul: 'Barang', isi: (s) => s.barangNama },
		{ judul: 'Unit', isi: (s) => unit(s.unitId), saring: 'pilihan' },
		{ judul: 'Sisa', isi: (s) => `${tulisJumlah(s.qty)} ${s.satuanDasar}` },
		{ judul: 'Nilai', isi: (s) => rupiah(s.nilai), angka: (s) => Number(s.nilai) }
	]);

	const WARNA = ['--aksen', '--biru', '--ungu', '--kuning', '--garis-kuat'];
	let irisan = $derived(komposisi(stok ?? [], 4));
	let donat = $derived.by(() => {
		const total = irisan.reduce((a, i) => a + i.sen, 0);
		let jalan = 0;
		const bagian = irisan.map((i, n) => {
			const dari = (jalan / total) * 100;
			jalan += i.sen;
			return `var(${WARNA[n]}) ${dari}% ${(jalan / total) * 100}%`;
		});
		return `conic-gradient(${bagian.join(', ')})`;
	});

	async function muat() {
		galat = '';
		try {
			const [semua, transaksi] = await Promise.all([
				semuaBaris((query) => ambil(api.GET('/api/stok', { params: { query } }))),
				ambil(api.GET('/api/transaksi', { params: { query: { ukuran: 100 } } }))
			]);
			unit = await namaUnit(sesi.punya('unit:baca'));
			terbaru = transaksi.data;
			jumlahDokumen = transaksi.total;
			stok = semua;
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			galat = `Ringkasan gagal dimuat: ${sebab.message}`;
		}
	}

	onMount(() => {
		if (bacaTransaksi) muat();
	});
</script>

<svelte:head><title>Beranda - {identitas.nama}</title></svelte:head>

<KepalaHalaman judul="Beranda" uraian="Ringkasan persediaan barang pakai habis." />

{#if galat}
	<p role="alert">{galat}</p>
	<button type="button" onclick={muat}>Coba lagi</button>
{:else if bacaTransaksi && !stok}
	<p role="status">Memuat ringkasan...</p>
{:else if bacaTransaksi && stok}
	<dl class="angka">
		<div class="kartu">
			<dt>Nilai persediaan</dt>
			<dd>{rupiah(dariSen(nilai))}</dd>
			<span class="ikon hijau" aria-hidden="true"><Ikon nama="uang" /></span>
		</div>
		<div class="kartu">
			<dt>Jenis barang tersedia</dt>
			<dd>{jenisBarang}</dd>
			<span class="ikon biru" aria-hidden="true"><Ikon nama="barang" /></span>
		</div>
		<div class="kartu">
			<dt>Dokumen transaksi</dt>
			<dd>{jumlahDokumen.toLocaleString('id-ID')}</dd>
			<span class="ikon kuning" aria-hidden="true"><Ikon nama="transaksi" /></span>
		</div>
	</dl>

	<div class="panel">
		<section class="kartu" aria-labelledby="judul-terbaru">
			<h2 id="judul-terbaru">Transaksi terbaru</h2>
			<Tabel
				judul="Transaksi terbaru"
				labelCari="Cari transaksi"
				kolom={kolomTransaksi}
				data={terbaru}
				ukuranAwal={BANYAK}
				kosong="Belum ada transaksi."
			/>
		</section>

		<section class="kartu" aria-labelledby="judul-komposisi">
			<h2 id="judul-komposisi">Komposisi nilai persediaan</h2>
			{#if irisan.length}
				<div class="donat" style:background={donat} aria-hidden="true"></div>
				<ul class="legenda">
					{#each irisan as i, n (n)}
						<li>
							<span class="titik" style:background="var({WARNA[n]})" aria-hidden="true"></span>
							<span>{i.nama}</span>
							<strong>{i.persen}%</strong>
						</li>
					{/each}
				</ul>
			{:else}
				<p>Belum ada nilai persediaan.</p>
				{#if sesi.punya('transaksi:buat')}
					<a href={ke('/transaksi/baru')}>Catat saldo awal atau pembelian</a>
				{/if}
			{/if}
		</section>

		<section class="kartu lebar" aria-labelledby="judul-stok">
			<h2 id="judul-stok">Stok bernilai terbesar</h2>
			<Tabel
				judul="Stok bernilai terbesar"
				labelCari="Cari barang atau unit"
				kolom={kolomStok}
				data={teratas}
				kunci={(s) => `${s.unitId}:${s.barangId}`}
				ukuranAwal={BANYAK}
				kosong="Belum ada stok. Catat saldo awal atau pembelian lebih dulu."
			/>
		</section>
	</div>
{:else}
	<ul class="pintasan">
		{#each menu as item (item.href)}
			<li><a href={ke(item.href)}><Ikon nama={item.ikon} /> Buka {item.label.toLowerCase()}</a></li>
		{/each}
	</ul>
{/if}

<style>
	.angka {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: 1rem;
		margin: 0 0 1rem;
	}

	.angka .kartu {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-content: start;
		column-gap: 0.75rem;
	}

	dt {
		color: var(--teks-redup);
	}

	dd {
		grid-column: 1;
		margin: 0.25rem 0 0;
		font-size: 1.625rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}

	.ikon {
		display: grid;
		grid-column: 2;
		grid-row: 1 / span 2;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: var(--radius);
	}

	.hijau {
		color: var(--utama);
		background: var(--utama-latar);
	}

	.biru {
		color: var(--biru);
		background: var(--biru-latar);
	}

	.kuning {
		color: var(--kuning);
		background: var(--kuning-latar);
	}

	.panel {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		align-items: start;
		gap: 1rem;
	}

	section {
		min-width: 0;
	}

	.lebar {
		grid-column: 1 / -1;
	}

	h2 {
		margin: 0 0 0.75rem;
		font-size: 1rem;
	}

	.donat {
		width: 10rem;
		height: 10rem;
		margin: 0.5rem auto 1.25rem;
		border-radius: 50%;
		mask: radial-gradient(closest-side, transparent 68%, #000 69%);
	}

	.legenda {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.legenda li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.25rem 0;
	}

	.legenda strong {
		margin-left: auto;
		font-variant-numeric: tabular-nums;
	}

	.titik {
		flex: none;
		width: 0.625rem;
		height: 0.625rem;
		border-radius: 50%;
	}

	.pintasan {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.pintasan a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 4rem;
		padding: 0 1.25rem;
		font-weight: 600;
		text-decoration: none;
		background: var(--permukaan);
		border: 1px solid var(--garis);
		border-radius: var(--radius-kartu);
		box-shadow: var(--bayang);
	}

	@media (max-width: 72rem) {
		.panel {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>

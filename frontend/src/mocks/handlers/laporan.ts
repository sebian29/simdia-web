import { http, HttpResponse } from 'msw';
import { dariSen, keSen } from '#lib/angka.ts';
import type { components } from '#lib/api/schema.d.ts';
import { JUDUL_LAPORAN, type JenisLaporan } from '#lib/laporan.ts';
import { tanggalPanjang, tanggalSah } from '#lib/periode.ts';
import { turunan } from '#lib/pohon.ts';
import { hargaPerDasar, LABEL_JENIS } from '#lib/transaksi.ts';
import { db, type DataMock } from '../db.ts';
import { nilaiBarang, type Sisa } from '../penilaian.ts';
import { idAsal, kejadianBarang, sisaLapisan, type Sumber } from '../stok.ts';
import { periksaHak, tidakBerhak, tidakDitemukan, unitDiizinkan } from './akses.ts';
import { galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];
type Barang = DataMock['barang'][number];
type Transaksi = Skema['Transaksi'];

interface Permintaan {
	unit: Set<string>;
	dari: string;
	sampai: string;
	/** Hanya untuk kartu barang. */
	barang?: Barang;
}

interface Isi {
	kolom: string[];
	baris: string[][];
	total: string[];
}

/** Satu lapisan yang masuk ke atau keluar dari satu unit. */
interface Gerak {
	arah: 'MASUK' | 'KELUAR';
	/** Urutan catat baris dokumennya. */
	urutan: number;
	barang: Barang;
	transaksi: Transaksi;
	unitId: string;
	qty: number;
	nilai: number;
	tanggalBeli: string;
	/** Harga beli per satuan dasar lapisannya, sen. */
	harga: number;
}

const namaUnit = (id: string) => db.data.unit.find((u) => u.id === id)?.nama ?? id;
const jumlah = <T>(daftar: T[], isi: (x: T) => number) => daftar.reduce((a, x) => a + isi(x), 0);

/** Harga dan tanggal beli sebuah lapisan, dari baris penerimaan asalnya. */
function beliLapisan(sumber: Sumber, lapisanId: string) {
	const { transaksi, item } = sumber.get(idAsal(lapisanId))!;
	return {
		tanggalBeli: transaksi.tanggal,
		harga: hargaPerDasar(keSen(item.nilai), keSen(item.qtyDasar))
	};
}

/** Seluruh gerak satu barang di semua unit; transfer keluar dari asal lalu masuk di tujuan. */
function gerakBarang(barang: Barang): Gerak[] {
	const { kejadian, sumber } = kejadianBarang(db.data.transaksi, barang.id);
	const { alokasi } = nilaiBarang(kejadian);
	return kejadian.flatMap((k) => {
		const { transaksi, item } = sumber.get(k.id)!;
		const dasar = { urutan: k.urutan, barang, transaksi };
		if (k.jenis === 'MASUK') {
			return [
				{
					...dasar,
					...beliLapisan(sumber, k.id),
					arah: 'MASUK' as const,
					unitId: k.unitId,
					qty: k.qty,
					nilai: keSen(item.nilai)
				}
			];
		}
		const keluar = alokasi
			.filter((a) => a.kejadianId === k.id)
			.map((a) => ({
				...dasar,
				...beliLapisan(sumber, a.lapisanId),
				arah: 'KELUAR' as const,
				unitId: k.unitId,
				qty: a.qty,
				nilai: a.nilai
			}));
		if (k.jenis !== 'TRANSFER') return keluar;
		return [
			...keluar,
			...keluar.map((g) => ({ ...g, arah: 'MASUK' as const, unitId: k.unitTujuanId! }))
		];
	});
}

/** Gerak dalam cakupan dan periode, urut tanggal lalu urutan catat. */
function gerak(p: Permintaan, barang = db.data.barang): Gerak[] {
	return barang
		.flatMap(gerakBarang)
		.filter(
			(g) =>
				p.unit.has(g.unitId) && g.transaksi.tanggal >= p.dari && g.transaksi.tanggal <= p.sampai
		)
		.sort(
			(a, b) => a.transaksi.tanggal.localeCompare(b.transaksi.tanggal) || a.urutan - b.urutan
		);
}

const uraian = (g: Gerak) => {
	if (g.transaksi.jenis !== 'TRANSFER') return LABEL_JENIS[g.transaksi.jenis];
	return g.arah === 'MASUK' ? 'Penerimaan internal' : 'Pengeluaran internal';
};

const keterangan = (g: Gerak) => g.transaksi.keterangan ?? '';

/** Baris total: angka di kolomnya, label di kolom nama, sisanya kosong. */
function barisTotal(kolom: string[], angka: Record<string, number>): string[] {
	return kolom.map((k) => {
		if (k in angka) return dariSen(angka[k]);
		return k === 'Nama barang' || k === 'Uraian' ? 'Jumlah' : '';
	});
}

type KolomBuku = [judul: string, isi: (g: Gerak) => string];

const awalan: KolomBuku[] = [
	['Tanggal', (g) => g.transaksi.tanggal],
	['Nomor dokumen', (g) => g.transaksi.nomorDokumen]
];
const barangnya: KolomBuku[] = [
	['Kode barang', (g) => `${g.barang.kode}.${g.barang.nusp}`],
	['Nama barang', (g) => g.barang.nama],
	['Satuan', (g) => g.barang.satuanDasar]
];
const angkanya: KolomBuku[] = [
	['Jumlah', (g) => dariSen(g.qty)],
	['Harga satuan (Rp)', (g) => dariSen(g.harga)],
	['Nilai (Rp)', (g) => dariSen(g.nilai)],
	['Keterangan', keterangan]
];
const tujuan: KolomBuku = [
	'Tujuan atau penerima',
	(g) =>
		[g.transaksi.unitTujuanId && namaUnit(g.transaksi.unitTujuanId), g.transaksi.penerima]
			.filter(Boolean)
			.join(', ')
];
const tanggalBeli: KolomBuku = ['Tanggal beli', (g) => g.tanggalBeli];
const unitnya: KolomBuku = ['Unit', (g) => namaUnit(g.unitId)];

function buku(kolom: KolomBuku[], gerak: Gerak[]): Isi {
	const judul = ['No', ...kolom.map(([j]) => j)];
	return {
		kolom: judul,
		baris: gerak.map((g, n) => [String(n + 1), ...kolom.map(([, isi]) => isi(g))]),
		total: gerak.length ? barisTotal(judul, { 'Nilai (Rp)': jumlah(gerak, (g) => g.nilai) }) : []
	};
}

const keluar = (p: Permintaan, jenis?: Transaksi['jenis']) =>
	gerak(p).filter((g) => g.arah === 'KELUAR' && (!jenis || g.transaksi.jenis === jenis));

function penerimaan(p: Permintaan): Isi {
	const asal = (g: Gerak) =>
		g.transaksi.jenis === 'TRANSFER' ? namaUnit(g.transaksi.unitId) : (g.transaksi.sumber ?? '');
	return buku(
		[
			...awalan,
			['Jenis', uraian],
			unitnya,
			['Asal perolehan', asal],
			...barangnya,
			...angkanya
		],
		gerak(p).filter((g) => g.arah === 'MASUK')
	);
}

const pengeluaran = (p: Permintaan) =>
	buku(
		[...awalan, ['Jenis', uraian], unitnya, tujuan, ...barangnya, tanggalBeli, ...angkanya],
		keluar(p)
	);

const penyaluran = (p: Permintaan) =>
	buku(
		[...awalan, unitnya, tujuan, ...barangnya, tanggalBeli, ...angkanya],
		keluar(p, 'PENYALURAN')
	);

const rusakUsang = (p: Permintaan) =>
	buku(
		[...awalan, unitnya, ...barangnya, tanggalBeli, ...angkanya],
		keluar(p, 'RUSAK_USANG')
	);

function kartuBarang(p: Permintaan): Isi {
	const barang = p.barang!;
	const kolom = [
		'No',
		'Tanggal',
		'Nomor dokumen',
		'Uraian',
		'Unit',
		'Tanggal beli',
		'Harga satuan (Rp)',
		'Masuk jumlah',
		'Masuk (Rp)',
		'Keluar jumlah',
		'Keluar (Rp)',
		'Saldo jumlah',
		'Saldo (Rp)'
	];
	const { kejadian, sumber } = kejadianBarang(db.data.transaksi, barang.id);
	const awal = sisaLapisan(kejadian, (t) => t < p.dari).filter((s) => p.unit.has(s.unitId));
	const dalam = gerak(p, [barang]);
	const saldo = { qty: 0, nilai: 0 };
	const total = { masukQty: 0, masuk: 0, keluarQty: 0, keluar: 0 };

	const barisSaldo = () => [dariSen(saldo.qty), dariSen(saldo.nilai)];
	const baris = awal.map((s: Sisa) => {
		const { tanggalBeli, harga } = beliLapisan(sumber, s.lapisanId);
		saldo.qty += s.qty;
		saldo.nilai += s.nilai;
		return [
			p.dari,
			'',
			'Saldo awal',
			namaUnit(s.unitId),
			tanggalBeli,
			dariSen(harga),
			'',
			'',
			'',
			'',
			...barisSaldo()
		];
	});
	for (const g of dalam) {
		const masuk = g.arah === 'MASUK';
		const tanda = masuk ? 1 : -1;
		saldo.qty += tanda * g.qty;
		saldo.nilai += tanda * g.nilai;
		total[masuk ? 'masukQty' : 'keluarQty'] += g.qty;
		total[masuk ? 'masuk' : 'keluar'] += g.nilai;
		const angka = [dariSen(g.qty), dariSen(g.nilai)];
		baris.push([
			g.transaksi.tanggal,
			g.transaksi.nomorDokumen,
			uraian(g),
			namaUnit(g.unitId),
			g.tanggalBeli,
			dariSen(g.harga),
			...(masuk ? angka : ['', '']),
			...(masuk ? ['', ''] : angka),
			...barisSaldo()
		]);
	}

	return {
		kolom,
		baris: baris.map((b, n) => [String(n + 1), ...b]),
		total: baris.length
			? barisTotal(kolom, {
					'Masuk jumlah': total.masukQty,
					'Masuk (Rp)': total.masuk,
					'Keluar jumlah': total.keluarQty,
					'Keluar (Rp)': total.keluar,
					'Saldo jumlah': saldo.qty,
					'Saldo (Rp)': saldo.nilai
				})
			: []
	};
}

/**
 * Saldo awal dan akhir diambil dari sisa lapisan mesin, mutasi dari gerak; keduanya dihitung
 * terpisah sehingga kolomnya saling menguji.
 */
function persediaan(p: Permintaan): Isi {
	const kolom = [
		'No',
		'Kode barang',
		'Nama barang',
		'Satuan',
		'Saldo awal jumlah',
		'Saldo awal (Rp)',
		'Masuk jumlah',
		'Masuk (Rp)',
		'Keluar jumlah',
		'Keluar (Rp)',
		'Saldo akhir jumlah',
		'Saldo akhir (Rp)'
	];
	const semua = [...db.data.barang]
		.sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
		.map((barang) => {
			const { kejadian } = kejadianBarang(db.data.transaksi, barang.id);
			const saldo = (lolos: (tanggal: string) => boolean) => {
				const sisa = sisaLapisan(kejadian, lolos).filter((s) => p.unit.has(s.unitId));
				return [jumlah(sisa, (s) => s.qty), jumlah(sisa, (s) => s.nilai)];
			};
			const dalam = gerak(p, [barang]);
			const mutasi = (arah: Gerak['arah']) => {
				const g = dalam.filter((g) => g.arah === arah);
				return [jumlah(g, (g) => g.qty), jumlah(g, (g) => g.nilai)];
			};
			const angka = [
				...saldo((t) => t < p.dari),
				...mutasi('MASUK'),
				...mutasi('KELUAR'),
				...saldo((t) => t <= p.sampai)
			];
			return { barang, angka };
		})
		.filter((x) => x.angka.some((n) => n !== 0));

	// Jumlah barang berbeda satuan tidak dijumlahkan.
	const nilai = Object.fromEntries(
		kolom.slice(4).flatMap((judul, i) =>
			judul.endsWith('(Rp)') ? [[judul, jumlah(semua, (x) => x.angka[i])]] : []
		)
	);
	return {
		kolom,
		baris: semua.map(({ barang, angka }, n) => [
			String(n + 1),
			`${barang.kode}.${barang.nusp}`,
			barang.nama,
			barang.satuanDasar,
			...angka.map(dariSen)
		]),
		total: semua.length ? barisTotal(kolom, nilai) : []
	};
}

function beritaAcara(p: Permintaan): Isi {
	const sah = db.data.opname
		.filter(
			(o) =>
				o.status === 'SAH' && p.unit.has(o.unitId) && o.tanggal >= p.dari && o.tanggal <= p.sampai
		)
		.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
	const baris = sah.flatMap((o) =>
		o.item.map((i) => {
			const barang = db.data.barang.find((b) => b.id === i.barangId)!;
			const selisih = keSen(i.qtyFisik!) - keSen(i.qtyBuku);
			return [
				o.nomorBa!,
				o.tanggal,
				namaUnit(o.unitId),
				`${barang.kode}.${barang.nusp}`,
				i.barangNama,
				i.satuanDasar,
				i.qtyBuku,
				i.qtyFisik!,
				dariSen(selisih),
				selisih > 0 ? 'Lebih' : selisih < 0 ? 'Kurang' : 'Sesuai'
			];
		})
	);
	return {
		kolom: [
			'No',
			'Nomor berita acara',
			'Tanggal',
			'Unit',
			'Kode barang',
			'Nama barang',
			'Satuan',
			'Stok buku jumlah',
			'Fisik jumlah',
			'Selisih jumlah',
			'Keterangan'
		],
		baris: baris.map((b, n) => [String(n + 1), ...b]),
		total: []
	};
}

const SUSUN: Record<JenisLaporan, (p: Permintaan) => Isi> = {
	penerimaan,
	pengeluaran,
	penyaluran,
	'kartu-barang': kartuBarang,
	'rusak-usang': rusakUsang,
	persediaan,
	'berita-acara-opname': beritaAcara
};

export const laporan = [
	http.get('*/api/laporan/:jenis', ({ params, request }) => {
		const akun = periksaHak('laporan:baca', 'laporan:ekspor');
		if (akun instanceof Response) return akun;
		const jenis = params.jenis as JenisLaporan;
		if (!Object.hasOwn(SUSUN, jenis)) return tidakDitemukan();

		const query = new URL(request.url).searchParams;
		const [unitId, barangId, dari, sampai] = ['unitId', 'barangId', 'dari', 'sampai'].map(
			(k) => query.get(k) ?? ''
		);
		const format = query.get('format') ?? 'json';
		const hak = format === 'json' ? 'laporan:baca' : 'laporan:ekspor';
		const cakupan = unitDiizinkan(akun, hak);
		if (!cakupan.size) return tidakBerhak();
		const unit = db.data.unit.find((u) => u.id === unitId);
		if (unitId && (!unit || !cakupan.has(unitId))) return tidakDitemukan();

		const barang = db.data.barang.find((b) => b.id === barangId);
		const salah = tidakSah({
			unitId: unit ? null : 'Pilih unit kerja',
			dari: tanggalSah(dari) ? null : 'Tanggal tidak sah',
			sampai: !tanggalSah(sampai)
				? 'Tanggal tidak sah'
				: sampai < dari
					? 'Tidak boleh sebelum tanggal awal'
					: null,
			barangId: jenis === 'kartu-barang' && !barang ? 'Pilih barang' : null,
			format: ['json', 'pdf', 'xlsx'].includes(format) ? null : 'Format tidak dikenal'
		});
		if (salah) return salah;
		if (format !== 'json') {
			return galat(501, 'TIDAK_TERSEDIA', 'Tersedia setelah backend tersambung');
		}

		const cakupanUnit = turunan(db.data.unit, unitId);
		const permintaan: Permintaan = { unit: cakupanUnit, dari, sampai, barang };
		const kepala: Record<string, string> = {
			'Pemerintah daerah': db.data.unit.find((u) => u.parentId === null)!.nama,
			'Unit kerja': unit!.nama,
			'Kode lokasi': unit!.kodeLokasi,
			...(cakupanUnit.size > 1 ? { Cakupan: 'Termasuk unit di bawahnya' } : {}),
			Periode: `${tanggalPanjang(dari)} s.d. ${tanggalPanjang(sampai)}`,
			...(jenis === 'kartu-barang'
				? {
						Barang: barang!.nama,
						'Kode barang (NUSP)': `${barang!.kode}.${barang!.nusp}`,
						Satuan: barang!.satuanDasar
					}
				: {})
		};
		const hasil: Skema['TabelLaporan'] = {
			judul: JUDUL_LAPORAN[jenis],
			kepala,
			...SUSUN[jenis](permintaan),
			ttd: unit!.pejabat
		};
		return HttpResponse.json(hasil);
	})
];

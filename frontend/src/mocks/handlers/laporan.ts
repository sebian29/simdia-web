/**
 * Laporan menurut bentuk lampiran Permendagri 47/2021 (lihat docs/lampiran-47-2021-laporan.md).
 * "Nama Barang" resmi adalah nama kodefikasinya; nama barang di aplikasi adalah "Spesifikasi Nama
 * Barang"-nya, dan NUSP adalah kode barang disambung nomor urut spesifikasi.
 */
import { http, HttpResponse } from 'msw';
import { dariSen, keSen } from '#lib/angka.ts';
import type { components } from '#lib/api/schema.d.ts';
import { JUDUL_LAPORAN, type JenisLaporan, NAMA_TINGKAT, type TingkatRekap } from '#lib/laporan.ts';
import {
	NAMA_SEMESTER,
	rentangSemester,
	semesterDari,
	tanggalPanjang,
	tanggalSah
} from '#lib/periode.ts';
import { turunan } from '#lib/pohon.ts';
import { hargaPerDasar, hariIni, LABEL_JENIS } from '#lib/transaksi.ts';
import { URUSAN } from '../unitDaerah.ts';
import { db, type DataMock } from '../db.ts';
import { nilaiBarang } from '../penilaian.ts';
import { idAsal, sisaLapisan, type Sumber } from '../stok.ts';
import { periksaHak, tidakBerhak, tidakDitemukan, unitDiizinkan } from './akses.ts';
import { galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];
type Barang = DataMock['barang'][number];
type Transaksi = Skema['Transaksi'];
type Kolom = Skema['KolomLaporan'];
type Bagian = Skema['BagianLaporan'];
type Tanda = Skema['TandaTangan'];
type Unit = Skema['Unit'];

interface Permintaan {
	unit: Set<string>;
	/** Unit yang dipilih; `unit` juga memuat turunannya. */
	dipilih: Unit;
	dari: string;
	sampai: string;
	/** Hanya untuk kartu barang. */
	barang?: Barang;
	/** Hanya untuk rekapitulasi. */
	tingkat: TingkatRekap;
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
	/** Harga beli per satuan dasar lapisannya, sen. */
	harga: number;
	/** Jenis dokumen yang membentuk lapisan ini. */
	perolehan: Transaksi['jenis'];
}

const namaUnit = (id: string) => db.data.unit.find((u) => u.id === id)?.nama ?? id;
const jumlah = <T>(daftar: T[], isi: (x: T) => number) => daftar.reduce((a, x) => a + isi(x), 0);
const namaKode = (kode: string) => db.data.kodeBarang.find((k) => k.kode === kode)?.nama ?? kode;
const nusp = (b: Barang) => `${b.kode}.${b.nusp}`;

/** Harga dan asal perolehan sebuah lapisan, dari baris penerimaan asalnya. */
function beliLapisan(sumber: Sumber, lapisanId: string) {
	const { transaksi, item } = sumber.get(idAsal(lapisanId))!;
	return {
		perolehan: transaksi.jenis,
		harga: hargaPerDasar(keSen(item.nilai), keSen(item.qtyDasar))
	};
}

/** Seluruh gerak satu barang di semua unit; transfer keluar dari asal lalu masuk di tujuan. */
function gerakBarang(barang: Barang): Gerak[] {
	const { kejadian, sumber } = db.stok(barang.id);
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
		.flatMap((b) => db.ingat(`gerak:${b.id}`, () => gerakBarang(b)))
		.filter(
			(g) =>
				p.unit.has(g.unitId) && g.transaksi.tanggal >= p.dari && g.transaksi.tanggal <= p.sampai
		)
		.sort(
			(a, b) => a.transaksi.tanggal.localeCompare(b.transaksi.tanggal) || a.urutan - b.urutan
		);
}

/** Sisa stok satu barang pada suatu titik waktu, digabung per harga satuan. */
interface Saldo {
	harga: number;
	qty: number;
	nilai: number;
}

function saldoBarang(barang: Barang, unit: Set<string>, lolos: (tanggal: string) => boolean) {
	const { kejadian, sumber } = db.stok(barang.id);
	const per = new Map<number, Saldo>();
	for (const s of sisaLapisan(kejadian, lolos)) {
		if (!unit.has(s.unitId)) continue;
		const { harga } = beliLapisan(sumber, s.lapisanId);
		const ada = per.get(harga) ?? { harga, qty: 0, nilai: 0 };
		ada.qty += s.qty;
		ada.nilai += s.nilai;
		per.set(harga, ada);
	}
	return [...per.values()].filter((s) => s.qty !== 0 || s.nilai !== 0);
}

const kolomnya =
	(jenis: Kolom['jenis']) =>
	(judul: string, grup?: string): Kolom => ({ judul, jenis, ...(grup && { grup }) });
const teks = kolomnya('teks');
const uang = kolomnya('uang');
const banyak = kolomnya('jumlah');

/** Baris total: angka di kolom yang disebut (indeks), label di kolom `label`, sisanya kosong. */
const barisTotal = (kolom: Kolom[], label: number, angka: Record<number, number>) =>
	kolom.map((_, i) => (i in angka ? dariSen(angka[i]) : i === label ? 'Jumlah' : ''));

/** Kolom disusun bersama isinya supaya keduanya tidak bisa bergeser. */
type Susunan<T> = [Kolom, (x: T, n: number) => string][];

function tabel<T>(susunan: Susunan<T>, data: T[]) {
	return {
		kolom: susunan.map(([k]) => k),
		baris: data.map((x, n) => susunan.map(([, isi]) => isi(x, n)))
	};
}

const spesifikasi = <T>(barang: (x: T) => Barang): Susunan<T> => [
	[teks('Kode Barang'), (x) => barang(x).kode],
	[teks('Nama Barang'), (x) => namaKode(barang(x).kode)],
	[teks('NUSP', 'Spesifikasi Barang'), (x) => nusp(barang(x))],
	[teks('Spesifikasi Nama Barang', 'Spesifikasi Barang'), (x) => barang(x).nama]
];

const uraian = (g: Gerak) => {
	if (g.transaksi.jenis !== 'TRANSFER') return LABEL_JENIS[g.transaksi.jenis];
	return g.arah === 'MASUK' ? 'Penerimaan internal' : 'Pengeluaran internal';
};

const penerima = (g: Gerak) =>
	[g.transaksi.unitTujuanId && namaUnit(g.transaksi.unitTujuanId), g.transaksi.penerima]
		.filter(Boolean)
		.join(', ');

/** Format resmi tidak punya kolom jenis maupun asal atau tujuan, jadi ditulis di Keterangan. */
const keterangan = (g: Gerak) => {
	const lawan =
		g.arah === 'KELUAR'
			? penerima(g)
			: g.transaksi.jenis === 'TRANSFER'
				? namaUnit(g.transaksi.unitId)
				: g.transaksi.sumber;
	return [uraian(g), lawan, g.transaksi.keterangan].filter(Boolean).join('; ');
};

/** II.I.3 dan II.I.4. */
function buku(daftar: Gerak[]) {
	const hasil = tabel<Gerak>(
		[
			[teks('No.'), (_, n) => String(n + 1)],
			[teks('Tanggal', 'Dokumen'), (g) => g.transaksi.tanggal],
			[teks('Nomor', 'Dokumen'), (g) => g.transaksi.nomorDokumen],
			[teks('Nama', 'Dokumen'), (g) => g.transaksi.namaDokumen ?? ''],
			...spesifikasi<Gerak>((g) => g.barang),
			[banyak('Jumlah'), (g) => dariSen(g.qty)],
			[teks('Satuan Barang'), (g) => g.barang.satuanDasar],
			[uang('Harga Satuan (Rp)'), (g) => dariSen(g.harga)],
			[uang('Nilai Total (Rp)'), (g) => dariSen(g.nilai)],
			[teks('Keterangan'), keterangan]
		],
		daftar
	);
	const total = daftar.length
		? barisTotal(hasil.kolom, 5, { 11: jumlah(daftar, (g) => g.nilai) })
		: [];
	return { ...hasil, total };
}

const keluar = (p: Permintaan, jenis?: Transaksi['jenis']) =>
	gerak(p).filter((g) => g.arah === 'KELUAR' && (!jenis || g.transaksi.jenis === jenis));

/** II.I.10. Dokumen penyaluran adalah BAST-nya. */
function penyaluran(p: Permintaan) {
	const daftar = keluar(p, 'PENYALURAN');
	const hasil = tabel<Gerak>(
		[
			[teks('No.'), (_, n) => String(n + 1)],
			[teks('Tanggal', 'BAST'), (g) => g.transaksi.tanggal],
			[teks('Nomor', 'BAST'), (g) => g.transaksi.nomorDokumen],
			...spesifikasi<Gerak>((g) => g.barang),
			[banyak('Jumlah'), (g) => dariSen(g.qty)],
			[uang('Harga Satuan (Rp)'), (g) => dariSen(g.harga)],
			[uang('Nilai Total (Rp)'), (g) => dariSen(g.nilai)],
			[teks('Tanggal', 'SPPB'), (g) => g.transaksi.sppbTanggal ?? ''],
			[teks('Nomor', 'SPPB'), (g) => g.transaksi.sppbNomor ?? ''],
			[teks('Penerima'), penerima],
			[teks('Keterangan'), (g) => g.transaksi.keterangan ?? '']
		],
		daftar
	);
	const total = daftar.length
		? barisTotal(hasil.kolom, 4, { 9: jumlah(daftar, (g) => g.nilai) })
		: [];
	return { ...hasil, total };
}

/**
 * II.I.5. Tiap mutasi diikuti posisi saldo, satu baris per harga satuan, karena FIFO bisa
 * menyisakan beberapa harga sekaligus.
 */
function kartuBarang(p: Permintaan) {
	const barang = p.barang!;
	const kolom = [
		teks('Tanggal'),
		...['Masuk', 'Keluar', 'Sisa/Saldo Barang Tersedia'].flatMap((grup) => [
			banyak('Jumlah', grup),
			uang('Harga Satuan (Rp)', grup),
			uang('Total (Rp)', grup)
		])
	];
	const saldo = new Map(saldoBarang(barang, p.unit, (t) => t < p.dari).map((s) => [s.harga, s]));
	const kosong = ['', '', ''];
	const angka = (s: Saldo) => [dariSen(s.qty), dariSen(s.harga), dariSen(s.nilai)];
	const posisi = () => {
		const ada = [...saldo.values()].filter((s) => s.qty !== 0 || s.nilai !== 0);
		return ada.length ? ada.map(angka) : [[dariSen(0), '', dariSen(0)]];
	};
	const tulis = (tanggal: string, masuk: string[], keluar: string[]) =>
		posisi().map((sisa, n) =>
			n === 0 ? [tanggal, ...masuk, ...keluar, ...sisa] : ['', ...kosong, ...kosong, ...sisa]
		);

	const baris = saldo.size ? tulis(p.dari, kosong, kosong) : [];
	for (const g of gerak(p, [barang])) {
		const masuk = g.arah === 'MASUK';
		const tanda = masuk ? 1 : -1;
		const s = saldo.get(g.harga) ?? { harga: g.harga, qty: 0, nilai: 0 };
		saldo.set(g.harga, { ...s, qty: s.qty + tanda * g.qty, nilai: s.nilai + tanda * g.nilai });
		const mutasi = angka(g);
		baris.push(...tulis(g.transaksi.tanggal, masuk ? mutasi : kosong, masuk ? kosong : mutasi));
	}
	return { kolom, baris, total: [] as string[] };
}

/** IV.I.2: satu baris per lapisan yang dikeluarkan sebagai rusak atau usang. */
function rusakUsang(p: Permintaan) {
	const daftar = keluar(p, 'RUSAK_USANG');
	const hasil = tabel<Gerak>(
		[
			...spesifikasi<Gerak>((g) => g.barang),
			[banyak('Jumlah'), (g) => dariSen(g.qty)],
			[teks('Satuan Barang'), (g) => g.barang.satuanDasar],
			[uang('Harga Satuan (Rp)'), (g) => dariSen(g.harga)],
			[uang('Nilai Total (Rp)'), (g) => dariSen(g.nilai)],
			[teks('Nomor', 'Berita Acara Perubahan Fisik'), (g) => g.transaksi.nomorDokumen],
			[teks('Tanggal', 'Berita Acara Perubahan Fisik'), (g) => g.transaksi.tanggal],
			[teks('Keterangan'), (g) => g.transaksi.keterangan ?? '']
		],
		daftar
	);
	const total = daftar.length
		? barisTotal(hasil.kolom, 1, { 7: jumlah(daftar, (g) => g.nilai) })
		: [];
	return { ...hasil, total };
}

/** II.O.1.10 dan II.O.2.10: rincian diapit subtotal jenis sampai sub rincian objek (level 3 ke 6). */
function daftarRusak(p: Permintaan) {
	const daftar = keluar(p, 'RUSAK_USANG').sort((a, b) =>
		nusp(a.barang).localeCompare(nusp(b.barang))
	);
	const rincian = tabel<Gerak>(
		[
			...spesifikasi<Gerak>((g) => g.barang),
			[banyak('Jumlah'), (g) => dariSen(g.qty)],
			[teks('Satuan Barang'), (g) => g.barang.satuanDasar],
			[uang('Harga Satuan (Rp)'), (g) => dariSen(g.harga)],
			[uang('Nilai Total (Rp)'), (g) => dariSen(g.nilai)],
			[teks('Cara Perolehan'), (g) => LABEL_JENIS[g.perolehan]],
			[teks('Status Penggunaan'), (g) => g.transaksi.statusPenggunaan ?? ''],
			[teks('Keterangan'), (g) => g.transaksi.keterangan ?? '']
		],
		daftar
	);
	const awalan = (g: Gerak, level: number) => g.barang.kode.split('.').slice(0, level).join('.');
	const baris: string[][] = [];
	daftar.forEach((g, n) => {
		for (const level of [3, 4, 5, 6]) {
			const kode = awalan(g, level);
			if (n > 0 && awalan(daftar[n - 1], level) === kode) continue;
			const nilai = jumlah(
				daftar.filter((x) => awalan(x, level) === kode),
				(x) => x.nilai
			);
			baris.push([kode, namaKode(kode), '', '', '', '', '', dariSen(nilai), '', '', '']);
		}
		baris.push(rincian.baris[n]);
	});
	const total = daftar.length
		? barisTotal(rincian.kolom, 1, { 7: jumlah(daftar, (g) => g.nilai) })
		: [];
	return { kolom: rincian.kolom, baris, total };
}

/** IV.I.10: posisi pada akhir periode. */
function persediaan(p: Permintaan) {
	const daftar = [...db.data.barang]
		.sort((a, b) => nusp(a).localeCompare(nusp(b)))
		.flatMap((barang) =>
			saldoBarang(barang, p.unit, (t) => t <= p.sampai).map((s) => ({ barang, ...s }))
		);
	type Baris = (typeof daftar)[number];
	const hasil = tabel<Baris>(
		[
			...spesifikasi<Baris>((x) => x.barang),
			[banyak('Jumlah'), (x) => dariSen(x.qty)],
			[uang('Harga Satuan (Rp)'), (x) => dariSen(x.harga)],
			[uang('Nilai Total Akhir Persediaan (Rp)'), (x) => dariSen(x.nilai)],
			[teks('Keterangan'), () => '']
		],
		daftar
	);
	const total = daftar.length
		? barisTotal(hasil.kolom, 1, { 6: jumlah(daftar, (x) => x.nilai) })
		: [];
	return { ...hasil, total };
}

/**
 * IV.L.1.1: nilai per objek (kode level 4). Saldo diambil dari sisa lapisan mesin dan mutasi dari
 * gerak; keduanya dihitung terpisah sehingga kolomnya saling menguji.
 */
function mutasi(p: Permintaan) {
	const objek = new Map<string, number[]>();
	for (const barang of db.data.barang) {
		const saldo = (lolos: (tanggal: string) => boolean) =>
			jumlah(saldoBarang(barang, p.unit, lolos), (s) => s.nilai);
		const dalam = gerak(p, [barang]);
		const arah = (a: Gerak['arah']) =>
			jumlah(
				dalam.filter((g) => g.arah === a),
				(g) => g.nilai
			);
		const angka = [
			saldo((t) => t < p.dari),
			arah('MASUK'),
			arah('KELUAR'),
			saldo((t) => t <= p.sampai)
		];
		if (angka.every((n) => n === 0)) continue;
		const kode = barang.kode.split('.').slice(0, 4).join('.');
		const ada = objek.get(kode) ?? [0, 0, 0, 0];
		objek.set(
			kode,
			ada.map((n, i) => n + angka[i])
		);
	}
	const daftar = [...objek].sort(([a], [b]) => a.localeCompare(b));
	type Baris = (typeof daftar)[number];
	const grup = 'Penggolongan dan Kodefikasi Barang';
	const hasil = tabel<Baris>(
		[
			[teks('Kode Barang', grup), ([kode]) => kode],
			[teks('Nama Barang', grup), ([kode]) => namaKode(kode)],
			[uang('Saldo Awal (Rp)'), ([, a]) => dariSen(a[0])],
			[uang('Nilai Mutasi Tambah (Rp)'), ([, a]) => dariSen(a[1])],
			[uang('Nilai Mutasi Kurang (Rp)'), ([, a]) => dariSen(a[2])],
			[uang('Saldo Akhir (Rp)'), ([, a]) => dariSen(a[3])]
		],
		daftar
	);
	const total = daftar.length
		? barisTotal(
				hasil.kolom,
				1,
				Object.fromEntries([0, 1, 2, 3].map((i) => [i + 2, jumlah(daftar, ([, a]) => a[i])]))
			)
		: [];
	return { ...hasil, total };
}

type Satu = Exclude<TingkatRekap, 'semua'>;

/** Kelompok sebuah unit pada tingkat rekap: kode untuk urutan dan nama untuk ditampilkan. */
function kelompok(u: Unit, tingkat: Satu): [kode: string, nama: string] {
	if (tingkat === 'sub' || u.parentId === null) return [u.kodeLokasi, u.nama];
	// OPD adalah leluhur tepat di bawah unit puncak.
	let opd = u;
	for (;;) {
		const induk = db.data.unit.find((x) => x.id === opd.parentId);
		if (!induk || induk.parentId === null) break;
		opd = induk;
	}
	if (tingkat === 'opd') return [opd.kodeLokasi, opd.nama];
	const bidang = opd.bidangKode;
	const urusan = URUSAN.find((x) => x.kode === bidang?.split('.')[0]);
	if (!urusan) return ['-', tingkat === 'urusan' ? 'Tanpa urusan' : 'Tanpa bidang'];
	if (tingkat === 'urusan') return [urusan.kode, urusan.nama];
	return [bidang!, urusan.bidang.find((b) => b.kode === bidang)?.nama ?? bidang!];
}

/** Judul kolom unit per tingkat; format aslinya dirinci per Pengguna Barang (satuan kerja). */
const KOLOM_TINGKAT: Record<TingkatRekap, string> = {
	semua: 'Urusan / Bidang / Pengguna Barang / Sub Satuan Kerja',
	urusan: 'Nama Urusan',
	bidang: 'Nama Bidang',
	opd: 'Nama Pengguna Barang',
	sub: 'Nama Sub Satuan Kerja'
};

/** Jenis barang persediaan pada kodefikasi. */
const JENIS_PERSEDIAAN = '1.1.7';

type Kelompok = {
	kode: string;
	nama: string;
	qty: number;
	nilai: number;
	anak: Map<string, Kelompok>;
};

/** Jalur unit dari teratas ke terbawah; unit puncak berdiri sendiri. */
function jalur(u: Unit): [kode: string, nama: string][] {
	if (u.parentId === null) return [[u.kodeLokasi, u.nama]];
	return (['urusan', 'bidang', 'opd', 'sub'] as const).map((t) => kelompok(u, t));
}

/** Pohon menjadi baris berurutan: induk dulu, lalu anaknya, dengan nomor 1, 1.1, 1.1.1, dst. */
function ratakan(
	anak: Map<string, Kelompok>,
	awalan = '',
	tingkat = 0
): (Kelompok & { nomor: string; tingkat: number })[] {
	return [...anak.values()]
		.sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }))
		.flatMap((k, i) => {
			const nomor = `${awalan}${i + 1}`;
			// OPD tanpa sub satuan kerja tidak diulang sebagai anaknya sendiri.
			const sendiri = k.anak.size === 1 && k.anak.has(k.kode);
			return [
				{ ...k, nomor, tingkat },
				...(sendiri ? [] : ratakan(k.anak, `${nomor}.`, tingkat + 1))
			];
		});
}

/**
 * IV.I.17: persediaan akhir periode per kelompok unit, menurut jenis. Dihitung sekali lewat seluruh
 * gerak, jadi total nilainya sama dengan saldo akhir pada laporan mutasi untuk unit yang sama.
 */
function rekapitulasi(p: Permintaan) {
	const perUnit = new Map<string, { qty: number; nilai: number }>();
	for (const barang of db.data.barang) {
		for (const g of db.ingat(`gerak:${barang.id}`, () => gerakBarang(barang))) {
			if (!p.unit.has(g.unitId) || g.transaksi.tanggal > p.sampai) continue;
			let saldo = perUnit.get(g.unitId);
			if (!saldo) perUnit.set(g.unitId, (saldo = { qty: 0, nilai: 0 }));
			const tanda = g.arah === 'MASUK' ? 1 : -1;
			saldo.qty += tanda * g.qty;
			saldo.nilai += tanda * g.nilai;
		}
	}
	const pohon = new Map<string, Kelompok>();
	for (const u of db.data.unit) {
		if (!p.unit.has(u.id)) continue;
		const saldo = perUnit.get(u.id);
		// Unit puncak bukan Pengguna Barang; hanya ditulis bila menyimpan persediaan sendiri.
		if (u.parentId === null && !saldo?.qty && !saldo?.nilai) continue;
		let cabang = pohon;
		for (const [kode, nama] of p.tingkat === 'semua' ? jalur(u) : [kelompok(u, p.tingkat)]) {
			const k = cabang.get(kode) ?? { kode, nama, qty: 0, nilai: 0, anak: new Map() };
			cabang.set(kode, k);
			k.qty += saldo?.qty ?? 0;
			k.nilai += saldo?.nilai ?? 0;
			cabang = k.anak;
		}
	}
	const daftar = ratakan(pohon);
	type Baris = (typeof daftar)[number];
	const hasil = tabel<Baris>(
		[
			[teks('No.'), (x) => x.nomor],
			[teks(KOLOM_TINGKAT[p.tingkat]), (x) => x.nama],
			[teks('Kode Barang'), () => JENIS_PERSEDIAAN],
			[teks('Nama Barang'), () => namaKode(JENIS_PERSEDIAAN)],
			[banyak('Jumlah'), (x) => dariSen(x.qty)],
			[uang('Nilai Total (Rp)'), (x) => dariSen(x.nilai)]
		],
		daftar
	);
	// Baris teratas sudah memuat seluruh turunannya.
	const teratas = daftar.filter((x) => x.tingkat === 0);
	const total = teratas.length
		? barisTotal(hasil.kolom, 1, {
				4: jumlah(teratas, (x) => x.qty),
				5: jumlah(teratas, (x) => x.nilai)
			})
		: [];
	return {
		...hasil,
		total,
		...(p.tingkat === 'semua' && { tingkatBaris: daftar.map((x) => x.tingkat) })
	};
}

const kepalaUnit = (u: Unit) => u.pejabat.find((x) => !/pengurus/i.test(x.jabatan));
const pengurus = (u: Unit) => u.pejabat.find((x) => /pengurus/i.test(x.jabatan));
const sebutan = (u: Unit) =>
	u.jenis === 'PENGELOLA'
		? 'Pengelola Barang'
		: u.jenis === 'PENGGUNA'
			? 'Pengguna Barang'
			: 'Kuasa Pengguna Barang';

const TITIK = '..............................';

function tanda(
	posisi: Tanda['posisi'],
	jabatan: string,
	orang?: { nama: string; nip: string },
	pengantar?: string
): Tanda {
	return {
		posisi,
		jabatan,
		nama: orang?.nama || TITIK,
		nip: orang?.nip || TITIK,
		...(pengantar && { pengantar })
	};
}

const tempatTanggal = (tanggal: string) =>
	`${db.data.identitas.tempat || TITIK}, ${tanggalPanjang(tanggal)}`;

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** IV.I.18 beserta lampirannya: satu dokumen untuk satu opname sah, hanya unit itu. */
function beritaAcara(p: Permintaan) {
	const kolom = [
		teks('No.'),
		teks('Kode Barang'),
		teks('Nama Barang'),
		banyak('Jumlah'),
		uang('Nilai (Rp)'),
		teks('Ket.')
	];
	const o = db.data.opname
		.filter(
			(o) =>
				o.status === 'SAH' &&
				o.unitId === p.dipilih.id &&
				o.tanggal >= p.dari &&
				o.tanggal <= p.sampai
		)
		.sort((a, b) => a.tanggal.localeCompare(b.tanggal))
		.at(-1);
	if (!o) {
		return { kolom, baris: [], total: [], nomor: null, narasi: [], ttd: [], lampiran: [] };
	}

	const unit = new Set([o.unitId]);
	const isi = o.item.map((i) => {
		const barang = db.data.barang.find((b) => b.id === i.barangId)!;
		return {
			barang,
			selisih: keSen(i.qtyFisik!) - keSen(i.qtyBuku),
			saldo: saldoBarang(barang, unit, (t) => t <= o.tanggal)
		};
	});
	const per = [...new Set(isi.map((x) => x.barang.kode))].sort().map((kode) => {
		const milik = isi.filter((x) => x.barang.kode === kode);
		const saldo = milik.flatMap((x) => x.saldo.map((s) => ({ barang: x.barang, ...s })));
		return {
			kode,
			qty: jumlah(saldo, (s) => s.qty),
			nilai: jumlah(saldo, (s) => s.nilai),
			selisih: jumlah(milik, (x) => x.selisih),
			saldo
		};
	});
	type Baris = (typeof per)[number];
	const hasil = tabel<Baris>(
		[
			[kolom[0], (_, n) => String(n + 1)],
			[kolom[1], (x) => x.kode],
			[kolom[2], (x) => namaKode(x.kode)],
			[kolom[3], (x) => dariSen(x.qty)],
			[kolom[4], (x) => dariSen(x.nilai)],
			[
				kolom[5],
				(x) =>
					x.selisih === 0
						? 'Sesuai'
						: `${x.selisih > 0 ? 'Lebih' : 'Kurang'} ${Math.abs(x.selisih) / 100}`
			]
		],
		per
	);

	const petugas = o.petugas;
	const penyimpan = pengurus(p.dipilih);
	const orang = (n: number, x: typeof petugas, jabatan: string) =>
		`${n}. Nama: ${x?.nama || TITIK}; NIP: ${x?.nip || TITIK}; ` +
		`Pangkat/Gol: ${x?.pangkat || TITIK}; Jabatan: ${x?.jabatan || jabatan}`;
	const [tahun, , tanggal] = o.tanggal.split('-').map(Number);
	const bulan = tanggalPanjang(o.tanggal).split(' ')[1];
	const hari = HARI[new Date(`${o.tanggal}T00:00:00Z`).getUTCDay()];

	return {
		...hasil,
		total: barisTotal(kolom, 2, { 4: jumlah(per, (x) => x.nilai) }),
		nomor: o.nomorBa,
		narasi: [
			`Pada hari ini ${hari} tanggal ${tanggal} bulan ${bulan} tahun ${tahun}, bertempat di ` +
				`${o.tempat || TITIK}, yang bertanda tangan di bawah ini:`,
			orang(1, petugas, TITIK),
			orang(2, penyimpan, 'Pengurus Barang'),
			`Telah melakukan pemeriksaan fisik berupa barang persediaan pada unit ${p.dipilih.nama} ` +
				'dengan hasil sebagai berikut:'
		],
		ttd: [
			tanda('kiri', petugas?.jabatan || 'Petugas Pemeriksa', petugas),
			tanda('kanan', 'Pengurus Barang', penyimpan, tempatTanggal(o.tanggal)),
			tanda('tengah', sebutan(p.dipilih), kepalaUnit(p.dipilih), 'Mengetahui,')
		],
		lampiran: per
			.filter((x) => x.saldo.length)
			.map((x): Bagian => {
				type Sisanya = (typeof x.saldo)[number];
				const rincian = tabel<Sisanya>(
					[
						[teks('No.'), (_, n) => String(n + 1)],
						[teks('NUSP'), (s) => nusp(s.barang)],
						[teks('Spesifikasi Nama Barang'), (s) => s.barang.nama],
						[banyak('Jumlah'), (s) => dariSen(s.qty)],
						[teks('Satuan'), (s) => s.barang.satuanDasar],
						[uang('Harga Satuan (Rp)'), (s) => dariSen(s.harga)],
						[uang('Nilai Total (Rp)'), (s) => dariSen(s.nilai)]
					],
					x.saldo
				);
				return {
					kepala: {
						Lampiran: 'BA Inventarisasi Fisik Persediaan (stock opname)',
						Tanggal: tanggalPanjang(o.tanggal),
						Nomor: o.nomorBa!,
						'Kode Barang': x.kode,
						'Nama Barang': namaKode(x.kode)
					},
					...rincian,
					total: barisTotal(rincian.kolom, 2, { 6: x.nilai })
				};
			})
	};
}

/** "SEMESTER I" dan "TAHUN 2026" bila periodenya tepat; selain itu rentangnya ditulis di kepala. */
function judulPeriode(dari: string, sampai: string) {
	const { tahun, semester } = semesterDari(dari);
	const pas = rentangSemester(tahun, semester);
	const akhir = sampai.slice(0, 4);
	const semesterPas = dari === pas.dari && sampai === pas.sampai;
	return {
		semester: semesterPas ? [NAMA_SEMESTER[semester].toUpperCase()] : [],
		tahun: [`TAHUN ${akhir === String(tahun) ? tahun : `${tahun}-${akhir}`}`],
		semesterPas,
		tahunPas: dari === `${tahun}-01-01` && sampai === `${tahun}-12-31`
	};
}

function susun(jenis: JenisLaporan, p: Permintaan): Skema['TabelLaporan'] {
	const { identitas } = db.data;
	const unit = p.dipilih;
	const periode = judulPeriode(p.dari, p.sampai);
	const rentang: Record<string, string> = {
		Periode: `${tanggalPanjang(p.dari)} s.d. ${tanggalPanjang(p.sampai)}`
	};
	const pengguna =
		unit.jenis === 'KUASA_PENGGUNA' || unit.jenis === 'SUB_UNIT'
			? namaUnit(unit.parentId!)
			: unit.nama;
	const pemda = { 'Pemerintah daerah': db.data.unit.find((u) => u.parentId === null)!.nama };
	const cakupan: Record<string, string> =
		p.unit.size > 1 ? { Cakupan: 'Termasuk unit di bawahnya' } : {};
	const pemegang = {
		'Kuasa Pengguna Barang': pengguna === unit.nama ? '-' : unit.nama,
		'Pengguna Barang': pengguna,
		...cakupan
	};
	const satuTtd = [tanda('kanan', sebutan(unit), kepalaUnit(unit), tempatTanggal(hariIni()))];
	const kosong = { narasi: [], ttd: [], lampiran: [] };
	const nama = JUDUL_LAPORAN[jenis].toUpperCase();

	switch (jenis) {
		case 'penerimaan':
		case 'pengeluaran':
		case 'penyaluran': {
			const isi =
				jenis === 'penyaluran'
					? penyaluran(p)
					: buku(jenis === 'penerimaan' ? gerak(p).filter((g) => g.arah === 'MASUK') : keluar(p));
			return {
				...kosong,
				...isi,
				judul: [nama, ...periode.tahun],
				kepala: { ...pemda, ...pemegang, ...(periode.tahunPas ? {} : rentang) }
			};
		}
		case 'kartu-barang': {
			const b = p.barang!;
			return {
				...kosong,
				...kartuBarang(p),
				judul: [nama],
				kepala: {
					...pemda,
					'Kode Barang': b.kode,
					'Nama Barang': namaKode(b.kode),
					'Satuan Barang': b.satuanDasar,
					NUSP: nusp(b),
					'Spesifikasi Nama Barang': b.nama,
					...pemegang,
					...rentang
				}
			};
		}
		case 'rekapitulasi':
			return {
				...kosong,
				...rekapitulasi(p),
				judul: [
					'REKAPITULASI PERSEDIAAN',
					'MENURUT JENIS',
					[identitas.provinsi, identitas.kabupatenKota].filter(Boolean).join(', ').toUpperCase(),
					// Tambahan untuk rekap yang tidak mencakup seluruh pemerintah daerah.
					unit.parentId === null ? '' : `${sebutan(unit)} ${unit.nama}`.toUpperCase(),
					...periode.semester,
					...periode.tahun
				].filter(Boolean),
				kepala: { ...pemda, ...(periode.semesterPas ? {} : rentang) }
			};
		case 'daftar-rusak':
			return {
				...kosong,
				...daftarRusak(p),
				judul: [
					`DAFTAR BMD PADA ${sebutan(unit).toUpperCase()}`,
					'PERSEDIAAN RUSAK BERAT ATAU USANG',
					[identitas.provinsi, identitas.kabupatenKota].filter(Boolean).join(', ').toUpperCase(),
					...periode.tahun
				].filter(Boolean),
				kepala: {
					...pemda,
					[sebutan(unit)]: unit.nama,
					'Kode Lokasi': unit.kodeLokasi,
					...cakupan,
					...(periode.tahunPas ? {} : rentang)
				},
				ttd: satuTtd
			};
		case 'rusak-usang':
		case 'persediaan':
		case 'mutasi': {
			const isi =
				jenis === 'rusak-usang'
					? rusakUsang(p)
					: jenis === 'persediaan'
						? persediaan(p)
						: mutasi(p);
			const judul =
				jenis === 'mutasi'
					? [
							'LAPORAN PERSEDIAAN MUTASI TAMBAH DAN KURANG',
							'MENURUT OBJEK',
							`${sebutan(unit)} ${unit.nama}`.toUpperCase()
						]
					: [nama];
			const kepala: Record<string, string> =
				jenis === 'mutasi'
					? {
							Provinsi: identitas.provinsi || '-',
							'Kabupaten/Kota': identitas.kabupatenKota || '-',
							...cakupan
						}
					: pemegang;
			return {
				...kosong,
				...isi,
				judul: [...judul, ...periode.semester, ...periode.tahun],
				kepala: { ...pemda, ...kepala, ...(periode.semesterPas ? {} : rentang) },
				ttd: satuTtd
			};
		}
		case 'berita-acara-opname': {
			const { nomor, ...isi } = beritaAcara(p);
			return {
				...isi,
				judul: [
					'BERITA ACARA INVENTARISASI FISIK PERSEDIAAN (STOCK OPNAME)',
					`Nomor : ${nomor ?? '-'}`
				],
				kepala: pemda
			};
		}
	}
}

export const laporan = [
	http.get('*/api/laporan/:jenis', ({ params, request }) => {
		const akun = periksaHak('laporan:baca', 'laporan:ekspor');
		if (akun instanceof Response) return akun;
		const jenis = params.jenis as JenisLaporan;
		if (!Object.hasOwn(JUDUL_LAPORAN, jenis)) return tidakDitemukan();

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
		const tingkat = (query.get('tingkat') || 'opd') as TingkatRekap;
		const salah = tidakSah({
			unitId: unit ? null : 'Pilih unit kerja',
			dari: tanggalSah(dari) ? null : 'Tanggal tidak sah',
			sampai: !tanggalSah(sampai)
				? 'Tanggal tidak sah'
				: sampai < dari
					? 'Tidak boleh sebelum tanggal awal'
					: null,
			barangId: jenis === 'kartu-barang' && !barang ? 'Pilih barang' : null,
			tingkat: Object.hasOwn(NAMA_TINGKAT, tingkat) ? null : 'Tingkat rekap tidak dikenal',
			format: ['json', 'pdf', 'xlsx'].includes(format) ? null : 'Format tidak dikenal'
		});
		if (salah) return salah;
		if (format !== 'json') {
			return galat(501, 'TIDAK_TERSEDIA', 'Tersedia setelah backend tersambung');
		}

		return HttpResponse.json(
			susun(jenis, {
				unit: turunan(db.data.unit, unitId),
				dipilih: unit!,
				dari,
				sampai,
				barang,
				tingkat
			})
		);
	})
];

/** Jenis laporan, dipakai bersama oleh layar dan data tiruan. */
import { rupiah, tulisJumlah } from './angka.ts';
import type { components } from './api/schema.d.ts';
import { tanggalAngka } from './periode.ts';

export type JenisLaporan = components['schemas']['JenisLaporan'];

export const JUDUL_LAPORAN: Record<JenisLaporan, string> = {
	penerimaan: 'Buku Penerimaan Persediaan',
	pengeluaran: 'Buku Pengeluaran Persediaan',
	penyaluran: 'Buku Penyaluran Persediaan',
	'kartu-barang': 'Kartu Barang Persediaan',
	'rusak-usang': 'Laporan Persediaan Rusak Berat atau Usang',
	'daftar-rusak': 'Daftar BMD Persediaan Rusak Berat atau Usang',
	persediaan: 'Laporan Persediaan',
	mutasi: 'Laporan Persediaan Mutasi Tambah dan Kurang',
	rekapitulasi: 'Rekapitulasi Persediaan per Unit Kerja',
	'berita-acara-opname': 'Berita Acara Stock Opname'
};

export type TingkatRekap = components['schemas']['TingkatRekap'];

export const NAMA_TINGKAT: Record<TingkatRekap, string> = {
	semua: 'Semua tingkat (berjenjang)',
	urusan: 'Urusan',
	bidang: 'Bidang',
	opd: 'Satuan kerja (OPD)',
	sub: 'Sub satuan kerja'
};

type JenisKolom = components['schemas']['KolomLaporan']['jenis'];

const angka = (jenis: JenisKolom, isi: string) => jenis !== 'teks' && /^-?\d+\.\d{2}$/.test(isi);

/** Isi sel untuk layar dan cetak: angka diberi pemisah ribuan menurut jenis kolomnya. */
export function tulisSel(jenis: JenisKolom, isi: string): string {
	if (!angka(jenis, isi)) return tanggalAngka(isi);
	return jenis === 'uang' ? rupiah(isi).replace('Rp', '') : tulisJumlah(isi);
}

type InfoLaporan = { singkat: string; uraian: string; grup: string };

export const INFO_LAPORAN: Record<JenisLaporan, InfoLaporan> = {
	penerimaan: {
		grup: 'Buku mutasi',
		singkat: 'Penerimaan',
		uraian: 'Barang yang masuk beserta dokumen dan nilai perolehannya.'
	},
	pengeluaran: {
		grup: 'Buku mutasi',
		singkat: 'Pengeluaran',
		uraian: 'Barang yang keluar dari gudang dengan harga beli asalnya.'
	},
	penyaluran: {
		grup: 'Buku mutasi',
		singkat: 'Penyaluran',
		uraian: 'Barang yang disalurkan kepada penerima di unit kerja.'
	},
	persediaan: {
		grup: 'Posisi persediaan',
		singkat: 'Persediaan',
		uraian: 'Saldo akhir periode per spesifikasi barang dan harga satuan (IV.I.10).'
	},
	mutasi: {
		grup: 'Posisi persediaan',
		singkat: 'Mutasi',
		uraian: 'Saldo awal, mutasi tambah dan kurang, serta saldo akhir per objek (IV.L.1.1).'
	},
	'kartu-barang': {
		grup: 'Posisi persediaan',
		singkat: 'Kartu barang',
		uraian: 'Riwayat satu barang, termasuk harga beli tiap lapisan.'
	},
	'rusak-usang': {
		grup: 'Posisi persediaan',
		singkat: 'Rusak atau usang',
		uraian: 'Laporan semester persediaan yang tidak lagi bisa dipakai (IV.I.2).'
	},
	'daftar-rusak': {
		grup: 'Posisi persediaan',
		singkat: 'Daftar BMD rusak',
		uraian: 'Daftar BMD persediaan rusak berat atau usang dengan subtotal kode barang (II.O).'
	},
	rekapitulasi: {
		grup: 'Posisi persediaan',
		singkat: 'Rekapitulasi',
		uraian: 'Persediaan akhir per urusan, bidang, satuan kerja, atau sub satuan kerja.'
	},
	'berita-acara-opname': {
		grup: 'Stock opname',
		singkat: 'Berita acara opname',
		uraian: 'Hasil hitung fisik yang sudah disahkan.'
	}
};

/** Angka API menjadi number untuk ekspor; teks lain dibiarkan. */
export const nilaiSel = (jenis: JenisKolom, isi: string): string | number =>
	angka(jenis, isi) ? Number(isi) : isi;

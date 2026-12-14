/** Jenis laporan, dipakai bersama oleh layar dan data tiruan. */
import { rupiah, tulisJumlah } from './angka.ts';
import type { components } from './api/schema.d.ts';

export type JenisLaporan = components['schemas']['JenisLaporan'];

export const JUDUL_LAPORAN: Record<JenisLaporan, string> = {
	penerimaan: 'Buku Penerimaan Persediaan',
	pengeluaran: 'Buku Pengeluaran Persediaan',
	penyaluran: 'Buku Penyaluran Persediaan',
	'kartu-barang': 'Kartu Barang Persediaan',
	'rusak-usang': 'Daftar Persediaan Rusak Berat atau Usang',
	persediaan: 'Laporan Persediaan',
	'berita-acara-opname': 'Berita Acara Stock Opname'
};

export const uangKolom = (judul: string) => judul.endsWith('(Rp)');
export const jumlahKolom = (judul: string) => /jumlah/i.test(judul);

/** Isi sel untuk layar dan cetak: angka diberi pemisah ribuan menurut judul kolomnya. */
export function tulisSel(judul: string, isi: string): string {
	if (!/^-?\d+\.\d{2}$/.test(isi)) return isi;
	if (uangKolom(judul)) return rupiah(isi).replace('Rp', '');
	return jumlahKolom(judul) ? tulisJumlah(isi) : isi;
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
		uraian: 'Saldo awal, masuk, keluar, dan saldo akhir per barang.'
	},
	'kartu-barang': {
		grup: 'Posisi persediaan',
		singkat: 'Kartu barang',
		uraian: 'Riwayat satu barang, termasuk harga beli tiap lapisan.'
	},
	'rusak-usang': {
		grup: 'Posisi persediaan',
		singkat: 'Rusak atau usang',
		uraian: 'Persediaan yang tidak lagi bisa dipakai.'
	},
	'berita-acara-opname': {
		grup: 'Stock opname',
		singkat: 'Berita acara opname',
		uraian: 'Hasil hitung fisik yang sudah disahkan.'
	}
};

/** Angka API menjadi number untuk ekspor; teks lain dibiarkan. */
export const nilaiSel = (judul: string, isi: string): string | number =>
	(uangKolom(judul) || jumlahKolom(judul)) && /^-?\d+\.\d{2}$/.test(isi) ? Number(isi) : isi;

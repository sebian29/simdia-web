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

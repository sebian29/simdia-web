/** Istilah dan hitungan transaksi yang dipakai bersama oleh layar dan data tiruan. */
import { kaliBagi } from './angka.ts';
import type { components } from './api/schema.d.ts';

type Skema = components['schemas'];
export type JenisTransaksi = Skema['JenisTransaksi'];
export type JenisBiaya = Skema['JenisBiaya'];

export const LABEL_JENIS: Record<JenisTransaksi, string> = {
	SALDO_AWAL: 'Saldo awal',
	PEMBELIAN: 'Pembelian',
	HIBAH: 'Hibah',
	PENGALIHAN_STATUS: 'Pengalihan status',
	KOREKSI_TAMBAH: 'Koreksi tambah',
	PENYALURAN: 'Penyaluran',
	TRANSFER: 'Transfer antar unit',
	RUSAK_USANG: 'Rusak atau usang',
	PENGHAPUSAN: 'Penghapusan',
	KOREKSI_KURANG: 'Koreksi kurang'
};

export const LABEL_BIAYA: Record<JenisBiaya, string> = {
	ONGKOS_KIRIM: 'Ongkos kirim',
	ADMIN: 'Biaya admin',
	PAJAK: 'Pajak',
	LAINNYA: 'Biaya lainnya',
	POTONGAN: 'Potongan'
};

const MASUK: JenisTransaksi[] = [
	'SALDO_AWAL',
	'PEMBELIAN',
	'HIBAH',
	'PENGALIHAN_STATUS',
	'KOREKSI_TAMBAH'
];

export const adalahMasuk = (jenis: JenisTransaksi) => MASUK.includes(jenis);

/** Biaya perolehan hanya untuk penerimaan; koreksi tambah mengembalikan barang, bukan membelinya. */
export const berbiaya = (jenis: JenisTransaksi) => adalahMasuk(jenis) && jenis !== 'KOREKSI_TAMBAH';

/** Total biaya dalam sen; potongan mengurangi. */
export const totalBiaya = (biaya: { jenis: JenisBiaya; nilai: number }[]) =>
	biaya.reduce((jumlah, b) => jumlah + (b.jenis === 'POTONGAN' ? -b.nilai : b.nilai), 0);

/** Batas akhir tanggal transaksi: hari ini menurut Asia/Jakarta, YYYY-MM-DD. */
export const hariIni = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

/** Bagian manual harus setanda dengan biaya bersih, dan nol bila bersihnya nol. Keduanya sen. */
export function salahTandaBagian(bagian: number, total: number): string | null {
	if (!bagian || Math.sign(bagian) === Math.sign(total)) return null;
	if (!total) return 'Harus nol karena biaya bersih nol';
	return total > 0 ? 'Harus nol atau lebih' : 'Harus nol atau kurang';
}

/** Jumlah dalam satuan dasar, atau null bila tidak pas dua angka desimal. Keduanya seperseratus. */
export function qtyDasar(qty: number, faktor: number): number | null {
	const hasil = BigInt(qty) * BigInt(faktor);
	const dasar = Number(hasil / 100n);
	return hasil % 100n === 0n && Number.isSafeInteger(dasar) ? dasar : null;
}

/** Nilai harga baris: jumlah (seperseratus) x harga satuan (sen); null bila di luar jangkauan. */
export function nilaiHarga(qty: number, harga: number): number | null {
	try {
		return kaliBagi(qty, harga, 100);
	} catch (galat) {
		if (galat instanceof RangeError) return null;
		throw galat;
	}
}

/** Harga per satuan dasar (sen), hanya untuk ditampilkan. */
export const hargaPerDasar = (nilai: number, qtyDasar: number) => kaliBagi(nilai, 100, qtyDasar);

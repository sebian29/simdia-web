/** Keadaan stok dari daftar transaksi: masukan mesin penilaian dan sisa lapisan pada suatu tanggal. */
import { keSen } from '../lib/angka.ts';
import type { components } from '../lib/api/schema.d.ts';
import { adalahMasuk } from '../lib/transaksi.ts';
import { nilaiBarang, type Kejadian, type Sisa } from './penilaian.ts';

type Transaksi = components['schemas']['Transaksi'];
type Item = components['schemas']['TransaksiItem'];

export type Sumber = Map<string, { transaksi: Transaksi; item: Item }>;

export type StokBarang = { kejadian: Kejadian[]; sumber: Sumber };

function kejadianBaris(transaksi: Transaksi, item: Item, urutan: number): Kejadian {
	const dasar = {
		id: item.id,
		urutan,
		tanggal: transaksi.tanggal,
		unitId: transaksi.unitId,
		qty: keSen(item.qtyDasar)
	};
	if (adalahMasuk(transaksi.jenis)) {
		return {
			...dasar,
			jenis: 'MASUK',
			// Tanpa harga isian, nilai tersimpan adalah hasil hitungan dan tidak dipakai lagi.
			nilai: item.hargaSatuan === undefined ? undefined : keSen(item.nilai),
			koreksi: transaksi.jenis === 'KOREKSI_TAMBAH',
			asalKejadianId: item.asalItemId
		};
	}
	return transaksi.jenis === 'TRANSFER'
		? { ...dasar, jenis: 'TRANSFER', unitTujuanId: transaksi.unitTujuanId }
		: { ...dasar, jenis: 'KELUAR' };
}

/**
 * Kejadian transaksi aktif per barang; urutan mengikuti urutan catat. `hanya` membatasi ke satu
 * barang tanpa menyusun yang lain.
 */
export function kelompokKejadian(daftar: Transaksi[], hanya?: string): Map<string, StokBarang> {
	const hasil = new Map<string, StokBarang>();
	let urutan = 0;
	for (const transaksi of daftar) {
		if (transaksi.status !== 'AKTIF') continue;
		for (const item of transaksi.item) {
			urutan++;
			if (hanya !== undefined && item.barangId !== hanya) continue;
			let stok = hasil.get(item.barangId);
			if (!stok) hasil.set(item.barangId, (stok = { kejadian: [], sumber: new Map() }));
			stok.sumber.set(item.id, { transaksi, item });
			stok.kejadian.push(kejadianBaris(transaksi, item, urutan));
		}
	}
	return hasil;
}

/** Kejadian satu barang dari transaksi aktif. */
export function kejadianBarang(daftar: Transaksi[], barangId: string): StokBarang {
	return kelompokKejadian(daftar, barangId).get(barangId) ?? { kejadian: [], sumber: new Map() };
}

/** Sisa lapisan semua unit setelah kejadian yang tanggalnya lolos `sampai`. */
export function sisaLapisan(kejadian: Kejadian[], sampai: (tanggal: string) => boolean): Sisa[] {
	return nilaiBarang(kejadian.filter((k) => sampai(k.tanggal))).sisa;
}

/** Id baris penerimaan asal; lapisan hasil transfer berbentuk "<transfer>/<asal>". */
export const idAsal = (lapisanId: string) => lapisanId.split('/').at(-1)!;

/** Jumlah stok satu barang di satu unit pada akhir `tanggal`, seperseratus. */
export function qtyUnit(kejadian: Kejadian[], unitId: string, tanggal: string) {
	return sisaLapisan(kejadian, (t) => t <= tanggal)
		.filter((s) => s.unitId === unitId)
		.reduce((a, s) => a + s.qty, 0);
}

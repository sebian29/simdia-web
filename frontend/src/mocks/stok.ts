/** Keadaan stok dari daftar transaksi: masukan mesin penilaian dan sisa lapisan pada suatu tanggal. */
import { keSen } from '../lib/angka.ts';
import type { components } from '../lib/api/schema.d.ts';
import { adalahMasuk } from '../lib/transaksi.ts';
import { nilaiBarang, type Kejadian, type Sisa } from './penilaian.ts';

type Transaksi = components['schemas']['Transaksi'];
type Item = components['schemas']['TransaksiItem'];

export type Sumber = Map<string, { transaksi: Transaksi; item: Item }>;

/** Kejadian satu barang dari transaksi aktif; urutan mengikuti urutan catat. */
export function kejadianBarang(daftar: Transaksi[], barangId: string) {
	const kejadian: Kejadian[] = [];
	const sumber: Sumber = new Map();
	let urutan = 0;
	for (const transaksi of daftar) {
		if (transaksi.status !== 'AKTIF') continue;
		for (const item of transaksi.item) {
			urutan++;
			if (item.barangId !== barangId) continue;
			sumber.set(item.id, { transaksi, item });
			const dasar = {
				id: item.id,
				urutan,
				tanggal: transaksi.tanggal,
				unitId: transaksi.unitId,
				qty: keSen(item.qtyDasar)
			};
			if (adalahMasuk(transaksi.jenis)) {
				kejadian.push({
					...dasar,
					jenis: 'MASUK',
					// Tanpa harga isian, nilai tersimpan adalah hasil hitungan dan tidak dipakai lagi.
					nilai: item.hargaSatuan === undefined ? undefined : keSen(item.nilai),
					koreksi: transaksi.jenis === 'KOREKSI_TAMBAH',
					asalKejadianId: item.asalItemId
				});
			} else if (transaksi.jenis === 'TRANSFER') {
				kejadian.push({ ...dasar, jenis: 'TRANSFER', unitTujuanId: transaksi.unitTujuanId });
			} else kejadian.push({ ...dasar, jenis: 'KELUAR' });
		}
	}
	return { kejadian, sumber };
}

/** Sisa lapisan semua unit setelah kejadian yang tanggalnya lolos `sampai`. */
export function sisaLapisan(kejadian: Kejadian[], sampai: (tanggal: string) => boolean): Sisa[] {
	return nilaiBarang(kejadian.filter((k) => sampai(k.tanggal))).sisa;
}

/** Id baris penerimaan asal; lapisan hasil transfer berbentuk "<transfer>/<asal>". */
export const idAsal = (lapisanId: string) => lapisanId.split('/').at(-1)!;

/** Jumlah stok satu barang di satu unit pada akhir `tanggal`, seperseratus. */
export function qtyUnit(daftar: Transaksi[], barangId: string, unitId: string, tanggal: string) {
	return sisaLapisan(kejadianBarang(daftar, barangId).kejadian, (t) => t <= tanggal)
		.filter((s) => s.unitId === unitId)
		.reduce((a, s) => a + s.qty, 0);
}

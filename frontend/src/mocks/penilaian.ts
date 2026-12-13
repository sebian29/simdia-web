/**
 * Mesin penilaian FIFO: fungsi murni atas seluruh kejadian satu barang di semua unit. Aturannya di
 * rencana induk, vektor ujinya di api/fixtures, dan backend Java harus menghasilkan angka yang sama.
 * Uang dalam sen, jumlah dalam seperseratus satuan dasar.
 */
import { kaliBagi } from '../lib/angka.ts';

export { bagiBiaya } from '../lib/angka.ts';

export interface Kejadian {
	id: string;
	/** Urutan catat; unik, memecah seri di tanggal yang sama. */
	urutan: number;
	tanggal: string;
	unitId: string;
	jenis: 'MASUK' | 'KELUAR' | 'TRANSFER';
	qty: number;
	/** MASUK: total nilai perolehan; kosong berarti harganya diturunkan. */
	nilai?: number;
	/** MASUK dari KOREKSI_TAMBAH, dengan atau tanpa harga. */
	koreksi?: boolean;
	/** MASUK koreksi: penyaluran yang harganya dipakai. */
	asalKejadianId?: string;
	/** TRANSFER. */
	unitTujuanId?: string;
}

export interface Alokasi {
	kejadianId: string;
	lapisanId: string;
	qty: number;
	nilai: number;
}

export interface Sisa {
	lapisanId: string;
	unitId: string;
	tanggalAsal: string;
	qty: number;
	nilai: number;
}

export interface HasilNilai {
	alokasi: Alokasi[];
	sisa: Sisa[];
}

export abstract class GalatPenilaian extends Error {
	abstract readonly kode: 'STOK_KURANG' | 'KOREKSI_MELEBIHI' | 'HARGA_TIDAK_ADA';
	constructor(readonly kejadianId: string) {
		super(kejadianId);
	}
}

export class StokKurang extends GalatPenilaian {
	readonly kode = 'STOK_KURANG';
	constructor(
		kejadianId: string,
		readonly unitId: string,
		readonly tersedia: number,
		readonly diminta: number
	) {
		super(kejadianId);
	}
}

export class KoreksiMelebihi extends GalatPenilaian {
	readonly kode = 'KOREKSI_MELEBIHI';
}

export class HargaTidakAda extends GalatPenilaian {
	readonly kode = 'HARGA_TIDAK_ADA';
}

interface Lapisan extends Sisa {
	urutanAsal: number;
	/** Urutan kejadian yang membentuk lapisan ini. */
	urutan: number;
}

type Bagian = { qty: number; nilai: number };

const banding = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Mengambil `qty` dari satu sisa, membawa nilainya sebanding; yang habis membawa seluruh nilai. */
function ambilDari(sumber: Bagian, qty: number): number {
	const nilai = qty === sumber.qty ? sumber.nilai : kaliBagi(sumber.nilai, qty, sumber.qty);
	sumber.qty -= qty;
	sumber.nilai -= nilai;
	return nilai;
}

const jumlahQty = (daftar: Bagian[]) => daftar.reduce((a, b) => a + b.qty, 0);

export function nilaiBarang(kejadian: Kejadian[]): HasilNilai {
	const berurut = [...kejadian].sort(
		(a, b) => banding(a.tanggal, b.tanggal) || a.urutan - b.urutan || banding(a.id, b.id)
	);
	const lapisan: Lapisan[] = [];
	const alokasi: Alokasi[] = [];
	/** Bagian yang diambil tiap kejadian keluar dan belum dikembalikan koreksi. */
	const belumKembali = new Map<string, Bagian[]>();
	/**
	 * Lapisan berharga terakhir yang masuk ke tiap unit (penerimaan atau transfer), sebagaimana saat
	 * masuk: sumber harga masuk yang tidak diberi nilai.
	 */
	const penerimaan = new Map<string, Bagian>();

	/** `sort` stabil, jadi lapisan yang seri mempertahankan urutan saat diambil dari asalnya. */
	function tambah(baru: Lapisan) {
		lapisan.push(baru);
		lapisan.sort(
			(a, b) =>
				banding(a.tanggalAsal, b.tanggalAsal) || a.urutanAsal - b.urutanAsal || a.urutan - b.urutan
		);
	}

	function hargaMasuk(k: Kejadian): number {
		if (k.asalKejadianId !== undefined) {
			const bagian = belumKembali.get(k.asalKejadianId) ?? [];
			if (k.qty > jumlahQty(bagian)) throw new KoreksiMelebihi(k.id);
			let perlu = k.qty;
			let nilai = 0;
			// Lapisan termuda lebih dulu.
			for (let i = bagian.length - 1; perlu > 0; i--) {
				const qty = Math.min(perlu, bagian[i].qty);
				if (!qty) continue;
				nilai += ambilDari(bagian[i], qty);
				perlu -= qty;
			}
			return nilai;
		}
		if (k.nilai !== undefined) return k.nilai;
		const terakhir = penerimaan.get(k.unitId);
		if (!terakhir) throw new HargaTidakAda(k.id);
		return kaliBagi(terakhir.nilai, k.qty, terakhir.qty);
	}

	for (const k of berurut) {
		if (k.jenis === 'MASUK') {
			tambah({
				lapisanId: k.id,
				unitId: k.unitId,
				tanggalAsal: k.tanggal,
				urutanAsal: k.urutan,
				urutan: k.urutan,
				qty: k.qty,
				nilai: hargaMasuk(k)
			});
			if (!k.koreksi && k.nilai !== undefined) {
				penerimaan.set(k.unitId, { qty: k.qty, nilai: k.nilai });
			}
			continue;
		}

		const milikUnit = lapisan.filter((l) => l.unitId === k.unitId && l.qty > 0);
		const tersedia = jumlahQty(milikUnit);
		if (k.qty > tersedia) throw new StokKurang(k.id, k.unitId, tersedia, k.qty);

		const diambil: { asal: Lapisan; qty: number; nilai: number }[] = [];
		let perlu = k.qty;
		for (const asal of milikUnit) {
			if (!perlu) break;
			const qty = Math.min(perlu, asal.qty);
			const nilai = ambilDari(asal, qty);
			perlu -= qty;
			alokasi.push({ kejadianId: k.id, lapisanId: asal.lapisanId, qty, nilai });
			diambil.push({ asal, qty, nilai });
		}
		belumKembali.set(
			k.id,
			diambil.map(({ qty, nilai }) => ({ qty, nilai }))
		);

		if (k.jenis === 'TRANSFER') {
			for (const { asal, qty, nilai } of diambil) {
				tambah({
					lapisanId: `${k.id}/${asal.lapisanId}`,
					unitId: k.unitTujuanId!,
					tanggalAsal: asal.tanggalAsal,
					urutanAsal: asal.urutanAsal,
					urutan: k.urutan,
					qty,
					nilai
				});
				penerimaan.set(k.unitTujuanId!, { qty, nilai });
			}
		}
	}

	return {
		alokasi,
		sisa: lapisan
			.filter((l) => l.qty > 0)
			.map(({ lapisanId, unitId, tanggalAsal, qty, nilai }) => ({
				lapisanId,
				unitId,
				tanggalAsal,
				qty,
				nilai
			}))
	};
}

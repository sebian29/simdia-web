/** Pembantu uji handler: isian pendek di atas klien asli, seperti yang dipakai layar. */
import { ambil, api } from '../lib/api/client.ts';
import type { components } from '../lib/api/schema.d.ts';
import { db } from './db.ts';

type Skema = components['schemas'];
type Input = Skema['TransaksiInput'];
type Baris = Skema['TransaksiItemInput'];

export function sebagai(id: string | null) {
	db.data.sesiPenggunaId = id;
}

export const kirim = (body: Input) =>
	ambil(
		api.POST('/api/transaksi', {
			params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
			body
		})
	);

export const isian = (
	jenis: Input['jenis'],
	nomorDokumen: string,
	ubahan: Partial<Input> = {}
): Input => ({
	jenis,
	nomorDokumen,
	tanggal: '2026-03-01',
	unitId: 'u-dinas-a',
	item: [],
	biaya: [],
	...ubahan
});

export const pulpen = (qty: string, ubahan: Partial<Baris> = {}): Baris => ({
	barangId: 'b-pulpen',
	satuan: 'pcs',
	qty,
	...ubahan
});

export const beli = (
	nomor: string,
	tanggal: string,
	qty: string,
	hargaSatuan: string,
	ubahan: Partial<Input> = {}
) => kirim(isian('PEMBELIAN', nomor, { tanggal, item: [pulpen(qty, { hargaSatuan })], ...ubahan }));

export const salur = (nomor: string, tanggal: string, qty: string, ubahan: Partial<Input> = {}) =>
	kirim(
		isian('PENYALURAN', nomor, {
			tanggal,
			penerima: 'Bidang Umum',
			item: [pulpen(qty)],
			...ubahan
		})
	);

/** Dari u-dinas-a ke u-dinas-b kecuali diubah. */
export const pindah = (nomor: string, tanggal: string, qty: string, ubahan: Partial<Input> = {}) =>
	kirim(
		isian('TRANSFER', nomor, {
			tanggal,
			unitTujuanId: 'u-dinas-b',
			item: [pulpen(qty)],
			...ubahan
		})
	);

export const batal = (id: string) =>
	ambil(
		api.POST('/api/transaksi/{id}/batalkan', {
			params: { path: { id } },
			body: { alasan: 'Salah catat' }
		})
	);

export const buatOpname = (ubahan: Partial<Skema['OpnameInput']> = {}) =>
	ambil(
		api.POST('/api/opname', {
			body: {
				unitId: 'u-dinas-a',
				tahun: 2026,
				semester: 1,
				tanggal: '2026-06-30',
				...ubahan
			}
		})
	);

export const hitungFisik = (id: string, fisik: Record<string, string | null>) =>
	ambil(
		api.PUT('/api/opname/{id}/item', {
			params: { path: { id } },
			body: { item: Object.entries(fisik).map(([barangId, qtyFisik]) => ({ barangId, qtyFisik })) }
		})
	);

export const sahkan = (id: string, nomorBa = 'BA-1') =>
	ambil(api.POST('/api/opname/{id}/sahkan', { params: { path: { id } }, body: { nomorBa } }));

export const batalOpname = (id: string, alasan = 'Salah hitung') =>
	ambil(
		api.POST('/api/opname/{id}/batalkan', { params: { path: { id } }, body: { alasan } })
	);

/** Membuat opname lalu mengesahkannya; fisik yang tidak diisi dianggap sama dengan buku. */
export async function opnameSah(
	ubahan: Partial<Skema['OpnameInput']> = {},
	fisik: Record<string, string> = {},
	nomorBa?: string
) {
	const opname = await buatOpname(ubahan);
	const semua = Object.fromEntries(opname.item.map((i) => [i.barangId, i.qtyBuku]));
	await hitungFisik(opname.id, { ...semua, ...fisik });
	return sahkan(opname.id, nomorBa);
}

export const tutup = (unitId = 'u-dinas-a', semester: 1 | 2 = 1, tahun = 2026) =>
	ambil(api.POST('/api/periode/tutup', { body: { unitId, tahun, semester } }));

export const buka = (unitId = 'u-dinas-a', semester: 1 | 2 = 1, alasan = 'Ada salah catat') =>
	ambil(api.POST('/api/periode/buka', { body: { unitId, tahun: 2026, semester, alasan } }));

export type JenisLaporan = Skema['JenisLaporan'];

export const laporan = (
	jenis: JenisLaporan,
	query: Partial<{
		unitId: string;
		barangId: string;
		tingkat: Skema['TingkatRekap'];
		dari: string;
		sampai: string;
		format: 'json' | 'pdf' | 'xlsx';
	}> = {}
) =>
	ambil(
		api.GET('/api/laporan/{jenis}', {
			params: {
				path: { jenis },
				query: { unitId: 'u-dinas-a', dari: '2026-01-01', sampai: '2026-06-30', ...query }
			}
		})
		// Bentuk biner hanya untuk ekspor, yang oleh data tiruan selalu ditolak.
	) as Promise<Skema['TabelLaporan']>;

/** Penjaga semester tertutup: tidak ada dokumen baru, pembatalan, atau perubahan nilai di dalamnya. */
import type { components } from '../lib/api/schema.d.ts';
import { NAMA_SEMESTER, rentangSemester, semesterDari } from '../lib/periode.ts';
import { db, type AkunMock } from './db.ts';
import { unitDiizinkan } from './handlers/akses.ts';
import { galat } from './handlers/galat.ts';
import { kejadianBarang, sisaLapisan } from './stok.ts';

type Skema = components['schemas'];
type Transaksi = Skema['Transaksi'];
type Periode = Skema['Periode'];

export const periodeUnit = (unitId: string, tahun: number, semester: number) =>
	db.data.periode.find(
		(p) => p.unitId === unitId && p.tahun === tahun && p.semester === semester
	);

export function periodeTertutup(unitId: string, tanggal: string): Periode | undefined {
	const { tahun, semester } = semesterDari(tanggal);
	const periode = periodeUnit(unitId, tahun, semester);
	return periode?.status === 'TERTUTUP' ? periode : undefined;
}

/** Unit yang bukunya disentuh dokumen: transfer juga masuk di unit tujuan. */
const unitDokumen = (t: Transaksi) =>
	t.jenis === 'TRANSFER' ? [t.unitId, t.unitTujuanId!] : [t.unitId];

/** Semester tertutup tempat dokumen itu sendiri bertanggal. */
export const periodeDokumen = (t: Transaksi): Periode[] =>
	unitDokumen(t).flatMap((unitId) => periodeTertutup(unitId, t.tanggal) ?? []);

/** Saldo awal, saldo akhir, dan nilai tiap baris yang dimiliki satu semester untuk satu barang. */
function potret(daftar: Transaksi[], barangId: string, periode: Periode) {
	const { dari, sampai } = rentangSemester(periode.tahun, periode.semester);
	const { kejadian } = kejadianBarang(daftar, barangId);
	const saldo = (lolos: (tanggal: string) => boolean) =>
		sisaLapisan(kejadian, lolos)
			.filter((s) => s.unitId === periode.unitId)
			.map((s) => [s.lapisanId, s.qty, s.nilai]);
	const baris = daftar
		.filter(
			(t) =>
				t.status === 'AKTIF' &&
				t.tanggal >= dari &&
				t.tanggal <= sampai &&
				unitDokumen(t).includes(periode.unitId)
		)
		.flatMap((t) =>
			t.item.filter((i) => i.barangId === barangId).map((i) => [i.id, i.nilai, i.alokasi])
		);
	return JSON.stringify([saldo((t) => t < dari), saldo((t) => t <= sampai), baris]);
}

/**
 * Semester tertutup yang isinya berbeda antara `lama` dan `baru`. Keduanya sudah dihitung ulang;
 * hanya barang dalam `barangIds` yang bisa berubah.
 */
export function periodeBerubah(lama: Transaksi[], baru: Transaksi[], barangIds: Set<string>) {
	return db.data.periode.filter(
		(p) =>
			p.status === 'TERTUTUP' &&
			[...barangIds].some((id) => potret(lama, id, p) !== potret(baru, id, p))
	);
}

/** Menyebut unit hanya bila dicakup pelaku; yang dicakup didahulukan. */
export function galatTertutup(periode: Periode[], akun: AkunMock) {
	const cakupan = unitDiizinkan(akun, 'transaksi:baca').union(unitDiizinkan(akun, 'opname:baca'));
	const terlihat = periode.find((p) => cakupan.has(p.unitId));
	let pesan = 'Ditolak karena akan mengubah semester yang sudah ditutup di unit lain';
	if (terlihat) {
		const unit = db.data.unit.find((u) => u.id === terlihat.unitId)?.nama;
		pesan = `${NAMA_SEMESTER[terlihat.semester]} ${terlihat.tahun} ${unit} sudah ditutup dan nilainya tidak boleh berubah`;
	}
	return galat(409, 'PERIODE_TERTUTUP', pesan, { tanggal: 'Menyentuh semester yang sudah ditutup' });
}

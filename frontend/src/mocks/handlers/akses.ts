import { HttpResponse, type JsonBodyType } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { db, type AkunMock } from '../db.ts';
import { galat } from './galat.ts';

type Hak = components['schemas']['Hak'];

export const akunSesi = () =>
	db.data.pengguna.find((p) => p.id === db.data.sesiPenggunaId && p.status === 'AKTIF');

export const SEMUA_HAK: Hak[] = [
	'pengguna:baca',
	'pengguna:kelola',
	'peran:kelola',
	'unit:baca',
	'unit:kelola',
	'kodefikasi:baca',
	'kodefikasi:kelola',
	'barang:baca',
	'barang:kelola',
	'transaksi:baca',
	'transaksi:buat',
	'transaksi:batalkan',
	'opname:baca',
	'opname:kelola',
	'periode:kelola',
	'laporan:baca',
	'laporan:ekspor',
	'audit:baca',
	'pengaturan:kelola',
	'tutupbuku:baca',
	'tutupbuku:ajukan',
	'tutupbuku:setujui',
	'tutupbuku:sahkan'
];

/** Menyangkut seluruh pemda, jadi hanya berlaku bila perannya berada di unit puncak. */
const HAK_PUSAT: Hak[] = [
	'peran:kelola',
	'audit:baca',
	'kodefikasi:kelola',
	'pengaturan:kelola'
];

/** Hanya boleh diberikan atau dikelola oleh yang juga memilikinya di unit itu. */
const HAK_ADMINISTRATIF: Hak[] = [
	'pengguna:baca',
	'pengguna:kelola',
	'peran:kelola',
	'unit:kelola',
	'kodefikasi:kelola',
	'audit:baca',
	'periode:kelola',
	'pengaturan:kelola'
];

const unitPuncak = (unitId: string) =>
	db.data.unit.some((u) => u.id === unitId && u.parentId === null);

const hakPeran = (kode: string) => db.data.peran.find((p) => p.kode === kode)?.hak ?? [];

/** Unit beserta semua induknya aktif; `kecuali` dianggap sudah nonaktif. */
export function unitBerlaku(unitId: string, kecuali?: string): boolean {
	const unit = db.data.unit.find((u) => u.id === unitId);
	if (!unit?.aktif || unit.id === kecuali) return false;
	return unit.parentId === null || unitBerlaku(unit.parentId, kecuali);
}

/** Unit tiap peran dalam `peran` yang memuat `hak`, beserta seluruh turunannya. */
function cakupanPeran(peran: AkunMock['peran'], hak: Hak): Set<string> {
	const diizinkan = new Set<string>();
	const tambah = (unitId: string) => {
		if (diizinkan.has(unitId)) return;
		diizinkan.add(unitId);
		for (const anak of db.data.unit) if (anak.parentId === unitId) tambah(anak.id);
	};
	for (const { kode, unitId } of peran) {
		if (!hakPeran(kode).includes(hak)) continue;
		if (HAK_PUSAT.includes(hak) && !unitPuncak(unitId)) continue;
		tambah(unitId);
	}
	return diizinkan;
}

/**
 * Unit tempat akun boleh memakai `hak`; satu-satunya tempat hak efektif dihitung. Peran di unit
 * nonaktif (atau di bawah induk nonaktif) tidak memberi apa pun, tetapi turunan nonaktif tetap
 * tercakup supaya bisa diaktifkan lagi. `akanNonaktif` menghitung keadaan sesudah unit itu mati.
 */
export function unitDiizinkan(akun: AkunMock, hak: Hak, akanNonaktif?: string): Set<string> {
	return cakupanPeran(
		akun.peran.filter((r) => unitBerlaku(r.unitId, akanNonaktif)),
		hak
	);
}

/** `hak` dipegang lewat peran di unit puncak. */
export const punyaDiPuncak = (akun: AkunMock, hak: Hak) =>
	[...unitDiizinkan(akun, hak)].some(unitPuncak);

export const hakEfektif = (akun: AkunMock) =>
	SEMUA_HAK.filter((h) => unitDiizinkan(akun, h).size > 0);

/** Administrator pusat (`peran:kelola` di unit puncak) tidak dibatasi perbandingan hak. */
const adminPusat = (akun: AkunMock) => unitDiizinkan(akun, 'peran:kelola').size > 0;

/** Pengelola tidak boleh menyentuh akun yang punya hak administratif di luar miliknya. */
export function bolehKelola(pelaku: AkunMock, sasaran: AkunMock) {
	return (
		adminPusat(pelaku) ||
		HAK_ADMINISTRATIF.every((hak) => {
			const punya = unitDiizinkan(pelaku, hak);
			// Peran sasaran dihitung apa adanya: unit yang sedang nonaktif bisa diaktifkan lagi.
			return [...cakupanPeran(sasaran.peran, hak)].every((unitId) => punya.has(unitId));
		})
	);
}

/** Tiap peran yang diberikan atau dicabut hanya memuat hak administratif milik pelaku di unit itu. */
export function bolehGantiPeran(
	pelaku: AkunMock,
	lama: { kode: string; unitId: string }[],
	baru: { kode: string; unitId: string }[]
) {
	if (adminPusat(pelaku)) return true;
	const ada = (daftar: typeof lama, r: (typeof lama)[number]) =>
		daftar.some((d) => d.kode === r.kode && d.unitId === r.unitId);
	const berubah = [
		...lama.filter((r) => !ada(baru, r)),
		...baru.filter((r) => !ada(lama, r))
	];
	return berubah.every(({ kode, unitId }) =>
		hakPeran(kode)
			.filter((hak) => HAK_ADMINISTRATIF.includes(hak))
			.every((hak) => unitDiizinkan(pelaku, hak).has(unitId))
	);
}

/** Akun sesi bila memiliki salah satu `hak`; selain itu balasan 401 atau 403 untuk dikembalikan. */
export function periksaHak(...hak: Hak[]): AkunMock | Response {
	const akun = akunSesi();
	if (!akun) return galat(401, 'BELUM_MASUK', 'Silakan masuk');
	const efektif = hakEfektif(akun);
	if (!hak.some((h) => efektif.includes(h))) return tidakBerhak();
	return akun;
}

export const tidakBerhak = () =>
	galat(403, 'TIDAK_BERHAK', 'Anda tidak berhak melakukan tindakan ini');

export const tidakDitemukan = () => galat(404, 'TIDAK_DITEMUKAN', 'Data tidak ditemukan');

/** Balasan daftar berhalaman; `teks` adalah isian yang dicocokkan dengan `cari`. */
export function halamanDari<T extends JsonBodyType>(
	request: Request,
	baris: T[],
	teks: (b: T) => string[]
) {
	const query = new URL(request.url).searchParams;
	const halaman = Math.max(1, Number(query.get('halaman')) || 1);
	const ukuran = Math.min(100, Math.max(1, Number(query.get('ukuran')) || 20));
	const cari = (query.get('cari') ?? '').toLowerCase();
	const cocok = cari ? baris.filter((b) => teks(b).join('\n').toLowerCase().includes(cari)) : baris;
	return HttpResponse.json({
		data: cocok.slice((halaman - 1) * ukuran, halaman * ukuran),
		total: cocok.length
	});
}

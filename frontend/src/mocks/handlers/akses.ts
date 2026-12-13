import { HttpResponse, type JsonBodyType } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { db, type AkunMock } from '../db.ts';
import { galat } from './galat.ts';

type Hak = components['schemas']['Hak'];

export const akunSesi = () =>
	db.data.pengguna.find((p) => p.id === db.data.sesiPenggunaId && p.status === 'AKTIF');

/** Akun sesi bila memiliki salah satu `hak`; selain itu balasan 401 atau 403 untuk dikembalikan. */
export function periksaHak(...hak: Hak[]): AkunMock | Response {
	const akun = akunSesi();
	if (!akun) return galat(401, 'BELUM_MASUK', 'Silakan masuk');
	if (!hak.some((h) => unitDiizinkan(akun, h).size > 0)) return tidakBerhak();
	return akun;
}

export const tidakBerhak = () =>
	galat(403, 'TIDAK_BERHAK', 'Anda tidak berhak melakukan tindakan ini');

export const tidakDitemukan = () => galat(404, 'TIDAK_DITEMUKAN', 'Data tidak ditemukan');

/** Unit yang dicakup `hak`: unit tiap peran yang memilikinya beserta seluruh turunannya. */
export function unitDiizinkan(akun: AkunMock, hak: Hak): Set<string> {
	const diizinkan = new Set<string>();
	const tambah = (unitId: string) => {
		if (diizinkan.has(unitId)) return;
		diizinkan.add(unitId);
		for (const anak of db.data.unit) if (anak.parentId === unitId) tambah(anak.id);
	};
	for (const { kode, unitId } of akun.peran) {
		if (db.data.peran.some((p) => p.kode === kode && p.hak.includes(hak))) tambah(unitId);
	}
	return diizinkan;
}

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

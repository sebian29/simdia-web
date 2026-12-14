import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { turunan, urutPohon } from '#lib/pohon.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db } from '../db.ts';
import { URUSAN } from '../unitDaerah.ts';
import { periksaHak, tidakBerhak, tidakDitemukan, unitDiizinkan } from './akses.ts';
import { catat } from './audit.ts';
import { badan, galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];
type Unit = Skema['Unit'];

const JENIS: Skema['JenisUnit'][] = ['PENGELOLA', 'PENGGUNA', 'KUASA_PENGGUNA', 'SUB_UNIT'];

export const BIDANG = new Set(URUSAN.flatMap((u) => u.bidang.map((b) => b.kode)));

const teks = (nilai: unknown) => (typeof nilai === 'string' ? nilai.trim() : '');

/** Hanya isian kontrak yang dikirim yang diambil; teks dipangkas. */
function isian(badan: Skema['UnitUbah']) {
	const { parentId, jenis, kodeLokasi, nama, punyaGudang, pejabat, aktif, bidangKode } = badan;
	const isi: Skema['UnitUbah'] = {};
	if (parentId !== undefined) isi.parentId = parentId;
	if (jenis !== undefined) isi.jenis = jenis;
	if (kodeLokasi !== undefined) isi.kodeLokasi = teks(kodeLokasi);
	if (nama !== undefined) isi.nama = teks(nama);
	if (punyaGudang !== undefined) isi.punyaGudang = punyaGudang;
	if (pejabat !== undefined) isi.pejabat = pejabat;
	if (aktif !== undefined) isi.aktif = aktif;
	if (bidangKode !== undefined) isi.bidangKode = bidangKode || null;
	return isi;
}

/** Memeriksa bentuk isian hasil gabungan; induk diperiksa terpisah karena bergantung pada cakupan. */
function periksaBentuk(unit: Omit<Unit, 'id' | 'parentId'>) {
	const salah: Record<string, string | null> = {
		nama: cekWajib(unit.nama),
		kodeLokasi: cekWajib(unit.kodeLokasi),
		jenis: JENIS.includes(unit.jenis) ? null : 'Pilih jenis unit',
		punyaGudang: typeof unit.punyaGudang === 'boolean' ? null : 'Harus ya atau tidak',
		aktif: typeof unit.aktif === 'boolean' ? null : 'Harus ya atau tidak',
		pejabat: Array.isArray(unit.pejabat) ? null : 'Daftar pejabat tidak sah',
		bidangKode:
			!unit.bidangKode || BIDANG.has(unit.bidangKode) ? null : 'Bidang urusan tidak dikenal'
	};
	if (Array.isArray(unit.pejabat)) {
		unit.pejabat.forEach((p, i) => {
			for (const k of ['jabatan', 'nama', 'nip'] as const) {
				salah[`pejabat[${i}].${k}`] = cekWajib(teks(p?.[k]));
			}
		});
	}
	return tidakSah(salah);
}

const indukSalah = (pesan: string) => tidakSah({ parentId: pesan })!;

const kodeGanda = (kodeLokasi: string, kecuali?: string) =>
	db.data.unit.some((u) => u.id !== kecuali && u.kodeLokasi === kodeLokasi)
		? galat(409, 'KODE_GANDA', 'Kode lokasi sudah dipakai', {
				kodeLokasi: 'Kode lokasi sudah dipakai'
			})
		: undefined;

/** Backend merujuk unit lewat id; mock menyalin namanya ke akun. */
export function salinNama({ id, nama }: Unit) {
	for (const akun of db.data.pengguna) {
		if (akun.unitId === id) akun.unitNama = nama;
		for (const r of akun.peran) if (r.unitId === id) r.unitNama = nama;
	}
}

export const unit = [
	http.get('*/api/unit', () => {
		const akun = periksaHak('unit:baca');
		if (akun instanceof Response) return akun;
		const cakupan = unitDiizinkan(akun, 'unit:baca');
		return HttpResponse.json(urutPohon(db.data.unit).filter((u) => cakupan.has(u.id)));
	}),

	http.get('*/api/urusan', () => {
		const akun = periksaHak('unit:baca');
		return akun instanceof Response ? akun : HttpResponse.json(URUSAN);
	}),

	http.post('*/api/unit', async ({ request }) => {
		const pelaku = periksaHak('unit:kelola');
		if (pelaku instanceof Response) return pelaku;

		const isi = isian((await badan<Skema['UnitInput'] | null>(request)) ?? {});
		const baru = { id: crypto.randomUUID(), nama: '', kodeLokasi: '', ...isi } as Unit;
		const salah = periksaBentuk(baru);
		if (salah) return salah;

		const induk = db.data.unit.find((u) => u.id === baru.parentId);
		if (!induk) return indukSalah('Pilih unit induk');
		if (!unitDiizinkan(pelaku, 'unit:kelola').has(induk.id)) return tidakBerhak();
		if (!induk.aktif) return indukSalah('Unit induk tidak aktif');
		const ganda = kodeGanda(baru.kodeLokasi);
		if (ganda) return ganda;

		db.data.unit.push(baru);
		catat('UNIT_DIBUAT', 'unit', baru.id, null, { ...baru });
		db.simpan();
		return HttpResponse.json(baru, { status: 201 });
	}),

	http.patch('*/api/unit/:id', async ({ params, request }) => {
		const pelaku = periksaHak('unit:kelola');
		if (pelaku instanceof Response) return pelaku;
		const isi = isian((await badan<Skema['UnitUbah'] | null>(request)) ?? {});

		const lama = db.data.unit.find((u) => u.id === params.id);
		if (!lama) return tidakDitemukan();
		const cakupan = unitDiizinkan(pelaku, 'unit:kelola');
		if (!cakupan.has(lama.id)) return tidakBerhak();

		const baru: Unit = { ...lama, ...isi };
		const salah = periksaBentuk(baru);
		if (salah) return salah;

		const pindah = baru.parentId !== lama.parentId;
		if (lama.parentId === null && (pindah || !baru.aktif)) {
			return galat(
				409,
				'STATUS_TIDAK_SESUAI',
				'Unit puncak tidak bisa dipindah atau dinonaktifkan'
			);
		}
		if (pindah) {
			const induk = db.data.unit.find((u) => u.id === baru.parentId);
			if (!induk) return indukSalah('Pilih unit induk');
			if (turunan(db.data.unit, lama.id).has(induk.id)) {
				const pesan = 'Induk tidak boleh berasal dari turunannya';
				return galat(422, 'SIKLUS', pesan, { parentId: pesan });
			}
			// Induk lama ikut diperiksa: tanpa itu admin SKPD bisa melepas unitnya sendiri.
			if (!cakupan.has(lama.parentId!) || !cakupan.has(induk.id)) return tidakBerhak();
			if (!induk.aktif) return indukSalah('Unit induk tidak aktif');
		}
		const ganda = kodeGanda(baru.kodeLokasi, lama.id);
		if (ganda) return ganda;
		if (
			lama.aktif &&
			!baru.aktif &&
			!unitDiizinkan(pelaku, 'unit:kelola', lama.id).has(lama.id)
		) {
			const pesan =
				'Hak Anda mengelola unit ini berasal dari unit ini sendiri. Minta administrator di unit atasnya untuk menonaktifkannya.';
			return galat(422, 'MENGUNCI_DIRI', pesan, { aktif: pesan });
		}

		const sebelum = { ...lama };
		Object.assign(lama, baru);
		salinNama(lama);
		catat('UNIT_DIUBAH', 'unit', lama.id, sebelum, { ...lama });
		db.simpan();
		return HttpResponse.json(lama);
	})
];

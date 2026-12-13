import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db, type AkunMock } from '../db.ts';
import {
	bolehGantiPeran,
	bolehKelola,
	halamanDari,
	SEMUA_HAK,
	periksaHak,
	tidakBerhak,
	tidakDitemukan,
	unitDiizinkan
} from './akses.ts';
import { catat } from './audit.ts';
import { badan, galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];
type PeranUnit = Skema['PeranUnit'];

/** Hak yang tidak boleh dicabut dari ADMINISTRATOR, supaya pemda tidak terkunci. */
const HAK_POKOK_ADMIN: Skema['Hak'][] = ['pengguna:kelola', 'peran:kelola'];

/** Isian yang boleh keluar dari server didaftar satu per satu. */
function publik(akun: AkunMock): Skema['Pengguna'] {
	const { id, nama, nip, email, unitId, unitNama, status, peran } = akun;
	return { id, nama, nip, email, unitId, unitNama, status, peran };
}

const ringkas = (akun: AkunMock) => ({
	status: akun.status,
	peran: akun.peran.map(({ kode, unitId }) => ({ kode, unitId }))
});

/** Administrator seluruh pemda: perannya berada di unit puncak. */
const adminPemda = (peran: PeranUnit[]) =>
	peran.some(
		(r) =>
			r.kode === 'ADMINISTRATOR' &&
			db.data.unit.some((u) => u.id === r.unitId && u.parentId === null)
	);

const adminTerakhir = (akun: AkunMock) =>
	akun.status === 'AKTIF' &&
	adminPemda(akun.peran) &&
	!db.data.pengguna.some((p) => p.id !== akun.id && p.status === 'AKTIF' && adminPemda(p.peran));

const tolakAdminTerakhir = () =>
	galat(
		422,
		'ADMIN_TERAKHIR',
		'Administrator aktif terakhir tidak boleh dinonaktifkan atau dicabut perannya'
	);

const statusSalah = (pesan: string) => galat(409, 'STATUS_TIDAK_SESUAI', pesan);

/**
 * Akun sasaran tindakan `pengguna:kelola`. Unit kerja dan seluruh peran yang sudah ada harus
 * berada dalam cakupan pelaku, dan sasaran tidak punya hak administratif melebihi pelaku.
 */
function sasaran(id: unknown) {
	const pelaku = periksaHak('pengguna:kelola');
	if (pelaku instanceof Response) return pelaku;
	const akun = db.data.pengguna.find((p) => p.id === id);
	if (!akun) return tidakDitemukan();
	const cakupan = unitDiizinkan(pelaku, 'pengguna:kelola');
	if (![akun, ...akun.peran].every((r) => cakupan.has(r.unitId))) return tidakBerhak();
	if (!bolehKelola(pelaku, akun)) return tidakBerhak();
	return { pelaku, akun, cakupan };
}

/** Peran pada unit dengan nama unitnya; isian yang tidak dikenal dicatat di `salah`. */
function peranUnit(
	{ kode, unitId }: { kode: string; unitId: string },
	salah: Record<string, string | null>,
	[isianKode, isianUnit]: [string, string]
): PeranUnit {
	const unit = db.data.unit.find((u) => u.id === unitId && u.aktif);
	salah[isianKode] = db.data.peran.some((p) => p.kode === kode) ? null : 'Pilih peran';
	salah[isianUnit] = unit ? null : 'Pilih unit kerja';
	return { kode, unitId, unitNama: unit?.nama ?? '' };
}

function periksaPeran({ kode, nama, hak }: Partial<Skema['PeranInput']>) {
	return tidakSah({
		kode:
			typeof kode === 'string' && /^[A-Z][A-Z0-9_]*$/.test(kode)
				? null
				: 'Huruf besar, angka, dan garis bawah, diawali huruf',
		nama: cekWajib(typeof nama === 'string' ? nama : ''),
		hak:
			Array.isArray(hak) && hak.every((h) => SEMUA_HAK.includes(h)) ? null : 'Hak tidak dikenal'
	});
}

const kodeGanda = () =>
	galat(409, 'KODE_GANDA', 'Kode peran sudah dipakai', { kode: 'Kode peran sudah dipakai' });

export const pengguna = [
	http.get('*/api/pengguna', ({ request }) => {
		const pelaku = periksaHak('pengguna:baca');
		if (pelaku instanceof Response) return pelaku;

		const cakupan = unitDiizinkan(pelaku, 'pengguna:baca');
		const baris = db.data.pengguna
			.filter((p) => cakupan.has(p.unitId))
			// Yang menunggu persetujuan lebih dulu, supaya tidak tenggelam di halaman belakang.
			.sort(
				(a, b) =>
					Number(b.status === 'MENUNGGU') - Number(a.status === 'MENUNGGU') ||
					a.nama.localeCompare(b.nama, 'id')
			)
			.map(publik);
		return halamanDari(request, baris, (p) => [p.nama, p.nip, p.email, p.unitNama]);
	}),

	http.post('*/api/pengguna/:id/setujui', async ({ params, request }) => {
		const hasil = sasaran(params.id);
		if (hasil instanceof Response) return hasil;
		const { pelaku, akun, cakupan } = hasil;
		if (akun.status !== 'MENUNGGU') return statusSalah('Akun ini tidak sedang menunggu persetujuan');

		const { peran, unitId } = (await badan<Skema['SetujuiInput'] | null>(request)) ?? {};
		const salah: Record<string, string | null> = {};
		const baru = peranUnit({ kode: peran!, unitId: unitId! }, salah, ['peran', 'unitId']);
		const balasan = tidakSah(salah);
		if (balasan) return balasan;
		if (!cakupan.has(baru.unitId) || !bolehGantiPeran(pelaku, akun.peran, [baru])) {
			return tidakBerhak();
		}

		const sebelum = ringkas(akun);
		akun.status = 'AKTIF';
		akun.peran = [baru];
		catat('PENGGUNA_DISETUJUI', 'pengguna', akun.id, sebelum, ringkas(akun));
		db.simpan();
		return HttpResponse.json(publik(akun));
	}),

	http.post('*/api/pengguna/:id/tolak', ({ params }) => {
		const hasil = sasaran(params.id);
		if (hasil instanceof Response) return hasil;
		const { akun } = hasil;
		if (akun.status !== 'MENUNGGU') return statusSalah('Akun ini tidak sedang menunggu persetujuan');

		const sebelum = ringkas(akun);
		akun.status = 'DITOLAK';
		catat('PENGGUNA_DITOLAK', 'pengguna', akun.id, sebelum, ringkas(akun));
		db.simpan();
		return HttpResponse.json(publik(akun));
	}),

	http.post('*/api/pengguna/:id/nonaktifkan', ({ params }) => {
		const hasil = sasaran(params.id);
		if (hasil instanceof Response) return hasil;
		const { akun } = hasil;
		if (akun.status !== 'AKTIF') return statusSalah('Hanya akun aktif yang bisa dinonaktifkan');
		if (adminTerakhir(akun)) return tolakAdminTerakhir();

		const sebelum = ringkas(akun);
		akun.status = 'NONAKTIF';
		catat('PENGGUNA_DINONAKTIFKAN', 'pengguna', akun.id, sebelum, ringkas(akun));
		if (db.data.sesiPenggunaId === akun.id) db.data.sesiPenggunaId = null;
		db.data.tokenReset = db.data.tokenReset.filter((t) => t.penggunaId !== akun.id);
		db.simpan();
		return HttpResponse.json(publik(akun));
	}),

	http.put('*/api/pengguna/:id/peran', async ({ params, request }) => {
		const hasil = sasaran(params.id);
		if (hasil instanceof Response) return hasil;
		const { pelaku, akun, cakupan } = hasil;

		const { peran } = (await badan<Skema['PeranPenggunaInput'] | null>(request)) ?? {};
		if (!Array.isArray(peran) || !peran.every((r) => typeof r === 'object' && r !== null)) {
			return tidakSah({ peran: 'Daftar peran tidak sah' })!;
		}
		const salah: Record<string, string | null> = {};
		const baru = peran.map((r, i) =>
			peranUnit(r, salah, [`peran[${i}].kode`, `peran[${i}].unitId`])
		);
		const balasan = tidakSah(salah);
		if (balasan) return balasan;
		if (!baru.every((r) => cakupan.has(r.unitId)) || !bolehGantiPeran(pelaku, akun.peran, baru)) {
			return tidakBerhak();
		}
		if (adminTerakhir(akun) && !adminPemda(baru)) return tolakAdminTerakhir();

		const sebelum = ringkas(akun);
		akun.peran = [...new Map(baru.map((r) => [`${r.kode}\n${r.unitId}`, r])).values()];
		catat('PERAN_PENGGUNA_DIUBAH', 'pengguna', akun.id, sebelum, ringkas(akun));
		db.simpan();
		return HttpResponse.json(publik(akun));
	}),

	http.get('*/api/peran', ({ request }) => {
		const pelaku = periksaHak('peran:kelola', 'pengguna:baca');
		if (pelaku instanceof Response) return pelaku;
		return halamanDari(request, db.data.peran, (p) => [p.kode, p.nama]);
	}),

	http.post('*/api/peran', async ({ request }) => {
		const pelaku = periksaHak('peran:kelola');
		if (pelaku instanceof Response) return pelaku;

		const isi = (await badan<Skema['PeranInput'] | null>(request)) ?? ({} as Skema['PeranInput']);
		const salah = periksaPeran(isi);
		if (salah) return salah;
		if (db.data.peran.some((p) => p.kode === isi.kode)) return kodeGanda();

		const peran = { id: crypto.randomUUID(), kode: isi.kode, nama: isi.nama, hak: isi.hak };
		db.data.peran.push(peran);
		catat('PERAN_DIBUAT', 'peran', peran.id, null, { ...peran });
		db.simpan();
		return HttpResponse.json(peran, { status: 201 });
	}),

	http.put('*/api/peran/:id', async ({ params, request }) => {
		const pelaku = periksaHak('peran:kelola');
		if (pelaku instanceof Response) return pelaku;
		const peran = db.data.peran.find((p) => p.id === params.id);
		if (!peran) return tidakDitemukan();

		const { kode, nama, hak } =
			(await badan<Skema['PeranInput'] | null>(request)) ?? ({} as Skema['PeranInput']);
		const salah = periksaPeran({ kode, nama, hak });
		if (salah) return salah;
		if (db.data.peran.some((p) => p.id !== peran.id && p.kode === kode)) return kodeGanda();
		if (
			peran.kode === 'ADMINISTRATOR' &&
			(kode !== peran.kode || !HAK_POKOK_ADMIN.every((h) => hak.includes(h)))
		) {
			return galat(
				422,
				'ADMIN_TERAKHIR',
				`Peran Administrator harus tetap berkode ADMINISTRATOR dan memiliki hak ${HAK_POKOK_ADMIN.join(' dan ')}`
			);
		}

		const sebelum = { ...peran };
		// Backend merujuk peran lewat id; mock lewat kode, jadi kode di pengguna ikut diganti.
		for (const p of db.data.pengguna) {
			for (const r of p.peran) if (r.kode === peran.kode) r.kode = kode;
		}
		Object.assign(peran, { kode, nama, hak });
		catat('PERAN_DIUBAH', 'peran', peran.id, sebelum, { ...peran });
		db.simpan();
		return HttpResponse.json(peran);
	}),

	http.get('*/api/hak', () => {
		const pelaku = periksaHak('peran:kelola');
		if (pelaku instanceof Response) return pelaku;
		return HttpResponse.json(SEMUA_HAK);
	})
];

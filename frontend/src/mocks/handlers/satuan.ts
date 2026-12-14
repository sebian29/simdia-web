import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db } from '../db.ts';
import { periksaHak, tidakDitemukan } from './akses.ts';
import { catat } from './audit.ts';
import { badan, galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];
type SatuanBarang = Skema['SatuanBarang'];

const teks = (nilai: unknown) => (typeof nilai === 'string' ? nilai.trim() : '');

function namaGanda(nama: string, kecuali?: string) {
	const sama = (s: SatuanBarang) => s.id !== kecuali && s.nama.toLowerCase() === nama.toLowerCase();
	if (!db.data.satuan.some(sama)) return;
	const pesan = 'Nama satuan sudah dipakai';
	return galat(409, 'KODE_GANDA', pesan, { nama: pesan });
}

const dipakai = (nama: string) =>
	db.data.barang.some((b) => b.satuanDasar === nama || b.satuan.some((s) => s.satuan === nama));

export const satuan = [
	http.get('*/api/satuan', () => {
		const akun = periksaHak('barang:baca');
		if (akun instanceof Response) return akun;
		return HttpResponse.json(
			[...db.data.satuan].sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
		);
	}),

	http.post('*/api/satuan', async ({ request }) => {
		const akun = periksaHak('kodefikasi:kelola');
		if (akun instanceof Response) return akun;
		const nama = teks((await badan<Skema['SatuanBarangInput'] | null>(request))?.nama);
		const salah = tidakSah({ nama: cekWajib(nama) }) ?? namaGanda(nama);
		if (salah) return salah;

		const baru: SatuanBarang = { id: crypto.randomUUID(), nama, aktif: true };
		db.data.satuan.push(baru);
		catat('SATUAN_DIBUAT', 'satuan', baru.id, null, { ...baru });
		db.simpan();
		return HttpResponse.json(baru, { status: 201 });
	}),

	http.patch('*/api/satuan/:id', async ({ params, request }) => {
		const akun = periksaHak('kodefikasi:kelola');
		if (akun instanceof Response) return akun;
		const isi = (await badan<Skema['SatuanBarangUbah'] | null>(request)) ?? {};
		const lama = db.data.satuan.find((s) => s.id === params.id);
		if (!lama) return tidakDitemukan();

		const nama = isi.nama === undefined ? lama.nama : teks(isi.nama);
		const aktif = isi.aktif ?? lama.aktif;
		const salah =
			tidakSah({
				nama: cekWajib(nama),
				aktif: typeof aktif === 'boolean' ? null : 'Harus ya atau tidak'
			}) ?? namaGanda(nama, lama.id);
		if (salah) return salah;
		if (nama !== lama.nama && dipakai(lama.nama)) {
			const pesan = 'Satuan yang sudah dipakai barang tidak bisa diganti namanya';
			return galat(409, 'STATUS_TIDAK_SESUAI', pesan, { nama: pesan });
		}

		const sebelum = { ...lama };
		Object.assign(lama, { nama, aktif });
		catat('SATUAN_DIUBAH', 'satuan', lama.id, sebelum, { ...lama });
		db.simpan();
		return HttpResponse.json(lama);
	})
];

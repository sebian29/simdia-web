import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db.ts';
import { server } from '../server.ts';

const api = (metode: string, jalur: string, isi?: unknown) =>
	fetch(`http://localhost${jalur}`, {
		method: metode,
		body: isi === undefined ? undefined : JSON.stringify(isi)
	}).then(async (r) => ({ status: r.status, isi: await r.json() }));

beforeAll(() => {
	server.listen({ onUnhandledFrame: 'error' });
	return () => server.close();
});

beforeEach(() => {
	db.reset();
	db.data.sesiPenggunaId = 'p-admin';
});

describe('master satuan', () => {
	it('menambah satuan dan menolak nama yang sama beda huruf besar', async () => {
		expect((await api('POST', '/api/satuan', { nama: ' galon ' })).isi.nama).toBe('galon');
		const ganda = await api('POST', '/api/satuan', { nama: 'Galon' });
		expect([ganda.status, ganda.isi.kode]).toEqual([409, 'KODE_GANDA']);
	});

	it('satuan terpakai tidak bisa diganti namanya, tetapi bisa dinonaktifkan', async () => {
		const ganti = await api('PATCH', '/api/satuan/s-rim', { nama: 'ream' });
		expect([ganti.status, ganti.isi.kode]).toEqual([409, 'STATUS_TIDAK_SESUAI']);
		expect((await api('PATCH', '/api/satuan/s-rim', { aktif: false })).isi.aktif).toBe(false);
	});

	it('barang hanya menerima satuan aktif dari master, kecuali yang sudah melekat', async () => {
		await api('PATCH', '/api/satuan/s-rim', { aktif: false });
		db.data.sesiPenggunaId = 'p-pengguna';
		const barang = { kodeBarangId: 'kb-1.1.7.01.03.02.001', nama: 'Kertas F4', satuan: [] };

		for (const satuanDasar of ['rim', 'sak']) {
			const tolak = await api('POST', '/api/barang', { ...barang, satuanDasar });
			expect(tolak.isi.errors.satuanDasar).toBe('Pilih satuan dari daftar master');
		}
		const lama = await api('PATCH', '/api/barang/b-hvs', { nama: 'Kertas HVS A4 80 gram' });
		expect(lama.status).toBe(200);
	});

	it('hanya pengelola kodefikasi yang mengubah master', async () => {
		db.data.sesiPenggunaId = 'p-pengguna';
		expect((await api('GET', '/api/satuan')).status).toBe(200);
		expect((await api('POST', '/api/satuan', { nama: 'galon' })).status).toBe(403);
	});
});

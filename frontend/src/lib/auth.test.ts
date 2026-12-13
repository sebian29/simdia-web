import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { db } from '../mocks/db.ts';
import { server } from '../mocks/server.ts';
import { ambil, api } from './api/client.ts';
import { sesi } from './auth.svelte.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
	db.reset();
	sesi.saya = null;
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test('muat tanpa sesi: saya null dan tidak punya hak', async () => {
	await sesi.muat();

	expect(sesi.saya).toBeNull();
	expect(sesi.punya('laporan:baca')).toBe(false);
});

test('muat dengan sesi mengisi saya dan hak', async () => {
	db.data.sesiPenggunaId = 'p-pimpinan';

	await sesi.muat();

	expect(sesi.saya?.nama).toBe('Contoh Pimpinan');
	expect(sesi.punya('laporan:baca')).toBe(true);
	expect(sesi.punya('pengguna:kelola')).toBe(false);
});

test('muat melempar bila server bermasalah, bukan dianggap belum masuk', async () => {
	server.use(http.get('*/api/auth/saya', () => new HttpResponse(null, { status: 502 })));

	await expect(sesi.muat()).rejects.toMatchObject({ status: 502 });
});

test('balasan 401 dari permintaan mana pun mengosongkan sesi', async () => {
	db.data.sesiPenggunaId = 'p-pimpinan';
	await sesi.muat();
	server.use(
		http.get('*/api/barang', () =>
			HttpResponse.json({ status: 401, kode: 'BELUM_MASUK' }, { status: 401 })
		)
	);

	await ambil(api.GET('/api/barang')).catch(() => {});

	expect(sesi.saya).toBeNull();
});

test('403 WAJIB_GANTI_PASSWORD di tengah sesi memuat ulang sesi', async () => {
	db.data.sesiPenggunaId = 'p-pimpinan';
	await sesi.muat();
	db.data.pengguna.find((p) => p.id === 'p-pimpinan')!.wajibGantiPassword = true;

	await expect(ambil(api.GET('/api/barang'))).rejects.toMatchObject({
		status: 403,
		kode: 'WAJIB_GANTI_PASSWORD'
	});

	expect(sesi.saya?.wajibGantiPassword).toBe(true);
});

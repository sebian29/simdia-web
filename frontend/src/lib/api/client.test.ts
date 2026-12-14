import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { db } from '../../mocks/db.ts';
import { server } from '../../mocks/server.ts';
import { ambil, api, GalatApi } from './client.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => db.reset());
afterEach(() => {
	server.resetHandlers();
	vi.unstubAllGlobals();
});
afterAll(() => server.close());

test('galat problem+json menjadi GalatApi', async () => {
	server.use(
		http.get('*/api/auth/saya', () =>
			HttpResponse.json(
				{ status: 401, kode: 'BELUM_MASUK', detail: 'Silakan masuk' },
				{ status: 401, headers: { 'Content-Type': 'application/problem+json' } }
			)
		)
	);
	await expect(ambil(api.GET('/api/auth/saya'))).rejects.toMatchObject({
		status: 401,
		kode: 'BELUM_MASUK'
	});
});

test('detail menjadi pesan dan peta errors ikut terbawa', async () => {
	server.use(
		http.post('*/api/auth/login', () =>
			HttpResponse.json(
				{ status: 400, kode: 'VALIDASI', detail: 'Isian tidak sah', errors: { email: 'Wajib diisi' } },
				{ status: 400, headers: { 'Content-Type': 'application/problem+json' } }
			)
		)
	);

	const galat = await ambil(api.POST('/api/auth/login', { body: { email: '', password: '' } })).catch(
		(sebab) => sebab
	);

	expect(galat).toBeInstanceOf(GalatApi);
	expect(galat.message).toBe('Isian tidak sah');
	expect(galat.errors).toEqual({ email: 'Wajib diisi' });
});

test('balasan galat yang bukan problem+json tetap menjadi GalatApi', async () => {
	server.use(
		http.get('*/api/auth/saya', () => new HttpResponse('<h1>Bad Gateway</h1>', { status: 502 }))
	);

	await expect(ambil(api.GET('/api/auth/saya'))).rejects.toMatchObject({
		status: 502,
		kode: 'GALAT_SERVER',
		errors: {}
	});
});

test('server yang tidak terjangkau menjadi GalatApi berstatus 0', async () => {
	server.use(http.get('*/api/auth/saya', () => HttpResponse.error()));

	const galat = await ambil(api.GET('/api/auth/saya')).catch((sebab) => sebab);

	expect(galat).toBeInstanceOf(GalatApi);
	expect(galat).toMatchObject({ status: 0, kode: 'TIDAK_TERHUBUNG' });
});

test('balasan 200 berisi HTML menjadi GalatApi', async () => {
	server.use(
		http.get(
			'*/api/auth/saya',
			() =>
				new HttpResponse('<!doctype html><title>Portal</title>', {
					headers: { 'Content-Type': 'text/html' }
				})
		)
	);

	const galat = await ambil(api.GET('/api/auth/saya')).catch((sebab) => sebab);

	expect(galat).toBeInstanceOf(GalatApi);
	expect(galat).toMatchObject({ status: 0, kode: 'BALASAN_TIDAK_SAH' });
	expect(galat.cause).toBeInstanceOf(SyntaxError);
});

test('mengirim cookie sesi dan token XSRF dari cookie', async () => {
	vi.stubGlobal('document', { cookie: 'a=1; XSRF-TOKEN=abc%3D; b=2' });
	// Diperiksa di fetch: pencegat MSW tidak meneruskan `credentials` ke handler.
	const kirim = vi.fn(globalThis.fetch);
	vi.stubGlobal('fetch', kirim);
	server.use(http.post('*/api/auth/logout', () => new HttpResponse(null, { status: 204 })));

	await expect(ambil(api.POST('/api/auth/logout'))).resolves.toBeUndefined();

	const permintaan = kirim.mock.calls[0][0] as Request;
	expect(permintaan.headers.get('X-XSRF-TOKEN')).toBe('abc=');
	expect(permintaan.credentials).toBe('include');
});

test('tanpa cookie XSRF-TOKEN header tidak dikirim', async () => {
	let header: string | null | undefined;
	server.use(
		http.post('*/api/auth/logout', ({ request }) => {
			header = request.headers.get('X-XSRF-TOKEN');
			return new HttpResponse(null, { status: 204 });
		})
	);

	await ambil(api.POST('/api/auth/logout'));

	expect(header).toBeNull();
});

test('mock: belum masuk dibalas 401', async () => {
	await expect(ambil(api.GET('/api/auth/saya'))).rejects.toMatchObject({
		status: 401,
		kode: 'BELUM_MASUK'
	});
});

test('mock: sesi aktif membalas pengguna beserta haknya', async () => {
	db.data.sesiPenggunaId = 'p-pimpinan';

	const saya = await ambil(api.GET('/api/auth/saya'));

	expect(saya).toEqual({
		id: 'p-pimpinan',
		nama: 'Contoh Pimpinan',
		email: 'pimpinan@contoh.test',
		wajibGantiPassword: false,
		nip: expect.stringMatching(/^\d{18}$/),
		foto: null,
		preferensi: { tema: 'sistem', aksen: 'hijau', padat: false },
		peran: [{ kode: 'PIMPINAN', unitId: 'u-dinas-a', unitNama: 'Dinas Contoh A' }],
		hak: [
			'unit:baca',
			'barang:baca',
			'transaksi:baca',
			'opname:baca',
			'laporan:baca',
			'laporan:ekspor',
			'tutupbuku:baca',
			'tutupbuku:setujui'
		]
	});
});

import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => db.reset());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const masuk = (email = 'pengguna@contoh.test') =>
	ambil(api.POST('/api/auth/login', { body: { email, password: 'Contoh-sandi-123' } }));
const ubah = (body: object) => ambil(api.PATCH('/api/auth/saya', { body }));
const FOTO = 'data:image/jpeg;base64,/9j/4AAQ';

test('akun tanpa pengaturan memakai nilai awal', async () => {
	await expect(masuk()).resolves.toMatchObject({
		foto: null,
		preferensi: { tema: 'sistem', aksen: 'hijau', padat: false }
	});
});

test('foto dan preferensi tersimpan per pengguna', async () => {
	await masuk();
	const preferensi = { tema: 'gelap', aksen: 'ungu', padat: true };

	await ubah({ foto: FOTO });
	await ubah({ preferensi });

	await expect(ambil(api.GET('/api/auth/saya'))).resolves.toMatchObject({ foto: FOTO, preferensi });
	await expect(masuk('pimpinan@contoh.test')).resolves.toMatchObject({
		foto: null,
		preferensi: { tema: 'sistem' }
	});
});

test('foto null menghapus foto', async () => {
	await masuk();
	await ubah({ foto: FOTO });

	await expect(ubah({ foto: null })).resolves.toMatchObject({ foto: null });
});

test.each([
	{ foto: 'https://contoh.test/a.png' },
	{ foto: 'data:image/svg+xml;base64,AAAA' },
	{ preferensi: { tema: 'neon', aksen: 'hijau', padat: false } }
])('isian %j ditolak', async (body) => {
	await masuk();
	await expect(ubah(body)).rejects.toMatchObject({ status: 400 });
});

test('tanpa sesi ditolak', async () => {
	await expect(ubah({ foto: null })).rejects.toMatchObject({ status: 401 });
});

test('akun yang wajib ganti password belum bisa mengubah profil', async () => {
	await masuk();
	db.data.pengguna.find((p) => p.email === 'pengguna@contoh.test')!.wajibGantiPassword = true;

	await expect(ubah({ foto: null })).rejects.toMatchObject({ kode: 'WAJIB_GANTI_PASSWORD' });
});

import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { getResponse } from 'msw';
import { ambil, api } from '../../lib/api/client.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';
import { handlers } from './index.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => db.reset());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const SANDI = 'Contoh-sandi-123';
const masuk = (email: string, password = SANDI) =>
	ambil(api.POST('/api/auth/login', { body: { email, password } }));
const akun = (id: string) => db.data.pengguna.find((p) => p.id === id)!;
const pendaftar = {
	nama: 'Pendaftar Baru',
	nip: '199001012015011001',
	email: 'baru@contoh.test',
	unitId: 'u-dinas-a',
	password: 'sandi-panjang-123'
};

test('csrf dibalas 204', async () => {
	await expect(ambil(api.GET('/api/auth/csrf'))).resolves.toBeUndefined();
});

test('masuk membuat sesi dan membalas Saya', async () => {
	const saya = await masuk('PIMPINAN@contoh.test');

	expect(saya).toMatchObject({ id: 'p-pimpinan', wajibGantiPassword: false });
	await expect(ambil(api.GET('/api/auth/saya'))).resolves.toEqual(saya);
});

test.each([
	['pimpinan@contoh.test', 'sandi-yang-salah'],
	['tidak-ada@contoh.test', SANDI]
])('masuk %s ditolak dengan pesan yang sama', async (email, password) => {
	await expect(masuk(email, password)).rejects.toMatchObject({
		status: 401,
		kode: 'KREDENSIAL_SALAH',
		message: 'Email atau password salah'
	});
	expect(db.data.sesiPenggunaId).toBeNull();
});

test.each([
	['MENUNGGU', 'MENUNGGU_PERSETUJUAN', 'menunggu persetujuan'],
	['DITOLAK', 'AKUN_DITOLAK', 'ditolak'],
	['NONAKTIF', 'AKUN_NONAKTIF', 'dinonaktifkan']
] as const)('akun %s tidak bisa masuk', async (status, kode, pesan) => {
	akun('p-pimpinan').status = status;

	await expect(masuk('pimpinan@contoh.test')).rejects.toMatchObject({
		status: 403,
		kode,
		message: expect.stringContaining(pesan)
	});
	expect(db.data.sesiPenggunaId).toBeNull();
});

test('status akun tidak terungkap bila password salah', async () => {
	akun('p-pimpinan').status = 'MENUNGGU';

	await expect(masuk('pimpinan@contoh.test', 'sandi-yang-salah')).rejects.toMatchObject({
		kode: 'KREDENSIAL_SALAH'
	});
});

test('keluar menghapus sesi', async () => {
	await masuk('pimpinan@contoh.test');

	await ambil(api.POST('/api/auth/logout'));

	await expect(ambil(api.GET('/api/auth/saya'))).rejects.toMatchObject({ status: 401 });
});

test('unit publik hanya memuat id dan nama unit aktif', async () => {
	db.data.unit.find((u) => u.id === 'u-kuasa-b')!.aktif = false;

	const unit = await ambil(api.GET('/api/publik/unit'));

	expect(unit).toContainEqual({ id: 'u-dinas-a', nama: 'Dinas Contoh A' });
	expect(unit.map((u) => u.id)).not.toContain('u-kuasa-b');
});

test('unit di bawah induk nonaktif tidak ditawarkan dan tidak bisa dipilih saat daftar', async () => {
	db.data.unit.find((u) => u.id === 'u-dinas-b')!.aktif = false;

	const unit = await ambil(api.GET('/api/publik/unit'));

	expect(unit.map((u) => u.id)).toEqual(['u-pemda', 'u-dinas-a', 'u-kuasa-a']);
	await expect(
		ambil(api.POST('/api/auth/register', { body: { ...pendaftar, unitId: 'u-kuasa-b' } }))
	).rejects.toMatchObject({ status: 400, errors: { unitId: expect.any(String) } });
});

test('daftar membuat akun MENUNGGU tanpa peran', async () => {
	await ambil(api.POST('/api/auth/register', { body: pendaftar }));

	expect(db.data.pengguna.at(-1)).toMatchObject({
		email: 'baru@contoh.test',
		status: 'MENUNGGU',
		unitNama: 'Dinas Contoh A',
		peran: []
	});
});

test('daftar dengan email terdaftar membalas sama dan tidak membuat akun', async () => {
	const jumlah = db.data.pengguna.length;

	await expect(
		ambil(api.POST('/api/auth/register', { body: { ...pendaftar, email: 'Admin@contoh.test' } }))
	).resolves.toBeUndefined();

	expect(db.data.pengguna).toHaveLength(jumlah);
});

test('daftar dengan isian salah dibalas 400 per isian', async () => {
	await expect(
		ambil(
			api.POST('/api/auth/register', {
				body: { nama: ' ', nip: '1', email: 'x', unitId: 'tak-ada', password: 'abc' }
			})
		)
	).rejects.toMatchObject({
		status: 400,
		kode: 'VALIDASI',
		errors: {
			nama: 'Wajib diisi',
			nip: 'NIP harus 18 digit',
			email: 'Format email tidak valid',
			unitId: 'Pilih unit kerja',
			password: 'Minimal 12 karakter'
		}
	});
});

test('lupa password membalas sama untuk email terdaftar dan tidak', async () => {
	const minta = (email: string) =>
		ambil(api.POST('/api/auth/lupa-password', { body: { email } }));

	await expect(minta('tidak-ada@contoh.test')).resolves.toBeUndefined();
	expect(db.data.tokenReset).toHaveLength(0);
	await expect(minta('pimpinan@contoh.test')).resolves.toBeUndefined();
	expect(db.data.tokenReset).toHaveLength(1);
});

async function mintaToken() {
	await ambil(api.POST('/api/auth/lupa-password', { body: { email: 'pimpinan@contoh.test' } }));
	return db.data.tokenReset[0].token;
}
const reset = (token: string, password = 'sandi-baru-sekali') =>
	ambil(api.POST('/api/auth/reset-password', { body: { token, password } }));

test('reset password memakai token sekali dan mencabut sesi', async () => {
	await masuk('pimpinan@contoh.test');
	const token = await mintaToken();

	await reset(token);

	expect(db.data.sesiPenggunaId).toBeNull();
	await expect(masuk('pimpinan@contoh.test', 'sandi-baru-sekali')).resolves.toMatchObject({
		id: 'p-pimpinan'
	});
	await expect(reset(token)).rejects.toMatchObject({ status: 422, kode: 'TOKEN_TIDAK_SAH' });
});

test('token kedaluwarsa setelah 30 menit', async () => {
	const token = await mintaToken();
	expect(db.data.tokenReset[0].berlakuSampai - Date.now()).toBeLessThanOrEqual(30 * 60_000);
	db.data.tokenReset[0].berlakuSampai = Date.now() - 1;

	await expect(reset(token)).rejects.toMatchObject({ kode: 'TOKEN_TIDAK_SAH' });
});

test('reset password pendek ditolak tanpa memakai token', async () => {
	const token = await mintaToken();

	await expect(reset(token, 'abc')).rejects.toMatchObject({
		status: 400,
		errors: { password: 'Minimal 12 karakter' }
	});
	await expect(reset(token)).resolves.toBeUndefined();
});

const ganti = (passwordLama: string, passwordBaru: string) =>
	ambil(api.POST('/api/auth/ganti-password', { body: { passwordLama, passwordBaru } }));

test('ganti password mematikan wajib ganti', async () => {
	akun('p-pimpinan').wajibGantiPassword = true;
	await masuk('pimpinan@contoh.test');

	await ganti(SANDI, 'sandi-baru-sekali');

	await expect(ambil(api.GET('/api/auth/saya'))).resolves.toMatchObject({
		wajibGantiPassword: false
	});
	expect(akun('p-pimpinan').password).toBe('sandi-baru-sekali');
});

test('ganti password: password lama salah dan baru pendek dibalas 400', async () => {
	await masuk('pimpinan@contoh.test');

	await expect(ganti('salah', 'abc')).rejects.toMatchObject({
		status: 400,
		errors: { passwordLama: 'Password lama salah', passwordBaru: 'Minimal 12 karakter' }
	});
});

test('ganti password: password baru yang sama dengan yang lama ditolak', async () => {
	akun('p-pimpinan').wajibGantiPassword = true;
	await masuk('pimpinan@contoh.test');

	await expect(ganti(SANDI, SANDI)).rejects.toMatchObject({
		status: 400,
		kode: 'VALIDASI',
		errors: { passwordBaru: 'Harus berbeda dari password lama' }
	});
	expect(akun('p-pimpinan').wajibGantiPassword).toBe(true);
});

test('ganti password tanpa sesi dibalas 401', async () => {
	await expect(ganti(SANDI, 'sandi-baru-sekali')).rejects.toMatchObject({ status: 401 });
});

test('selama wajib ganti password endpoint lain membalas 403', async () => {
	akun('p-admin').wajibGantiPassword = true;
	await masuk('admin@contoh.test');

	for (const permintaan of [api.GET('/api/barang'), api.GET('/api/publik/unit')]) {
		await expect(ambil<unknown>(permintaan)).rejects.toMatchObject({
			status: 403,
			kode: 'WAJIB_GANTI_PASSWORD'
		});
	}
	await expect(ambil(api.GET('/api/auth/csrf'))).resolves.toBeUndefined();
	await expect(ambil(api.POST('/api/auth/logout'))).resolves.toBeUndefined();
});

test('penolakan wajib ganti password tidak menyentuh berkas sumber bernama api', async () => {
	akun('p-admin').wajibGantiPassword = true;
	db.data.sesiPenggunaId = 'p-admin';

	const modul = new Request('http://localhost/src/lib/api/client.ts');

	await expect(getResponse(handlers, modul)).resolves.toBeUndefined();
});

test('reset dengan password yang sedang dipakai ditolak tanpa memakai token', async () => {
	akun('p-pimpinan').wajibGantiPassword = true;
	const token = await mintaToken();

	await expect(reset(token, SANDI)).rejects.toMatchObject({
		status: 400,
		kode: 'VALIDASI',
		errors: { password: 'Harus berbeda dari password lama' }
	});
	expect(akun('p-pimpinan').wajibGantiPassword).toBe(true);
	await expect(reset(token)).resolves.toBeUndefined();
});

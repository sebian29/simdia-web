import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import type { paths } from '../../lib/api/schema.d.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => db.reset());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const SANDI = 'Contoh-sandi-123';
const sebagai = (id: string) => (db.data.sesiPenggunaId = id);
const masuk = (email: string, password = SANDI) =>
	ambil(api.POST('/api/auth/login', { body: { email, password } }));

type Query = NonNullable<paths['/api/audit']['get']['parameters']['query']>;
const audit = (query: Query = {}) => ambil(api.GET('/api/audit', { params: { query } }));
const aksiTercatat = () => db.data.audit.map((a) => a.aksi);

test('setiap perubahan lewat auth tercatat tanpa password atau token', async () => {
	await expect(masuk('pimpinan@contoh.test', 'rahasia-salah-1')).rejects.toThrow();
	await masuk('pimpinan@contoh.test');
	await ambil(
		api.POST('/api/auth/ganti-password', {
			body: { passwordLama: SANDI, passwordBaru: 'rahasia-baru-2' }
		})
	);
	await ambil(api.POST('/api/auth/logout'));
	await ambil(
		api.POST('/api/auth/register', {
			body: {
				nama: 'Pendaftar',
				nip: '199001012015011001',
				email: 'baru@contoh.test',
				unitId: 'u-dinas-a',
				password: 'rahasia-daftar-3'
			}
		})
	);
	await ambil(api.POST('/api/auth/lupa-password', { body: { email: 'pimpinan@contoh.test' } }));
	const token = db.data.tokenReset[0].token;
	await ambil(
		api.POST('/api/auth/reset-password', { body: { token, password: 'rahasia-reset-4' } })
	);

	expect(aksiTercatat()).toEqual([
		'LOGIN_GAGAL',
		'LOGIN_BERHASIL',
		'PASSWORD_DIGANTI',
		'LOGOUT',
		'PENGGUNA_DIDAFTARKAN',
		'PASSWORD_RESET_DIMINTA',
		'PASSWORD_DIRESET'
	]);
	expect(db.data.audit.every((a) => a.ip && a.waktu && a.pelaku)).toBe(true);
	const teks = JSON.stringify(db.data.audit);
	for (const rahasia of [SANDI, 'rahasia-', token]) expect(teks).not.toContain(rahasia);
});

test('login gagal dengan email tak dikenal tidak menyimpan teks yang diketik', async () => {
	await expect(masuk('rahasia-salah-ketik', 'x')).rejects.toThrow();

	expect(aksiTercatat()).toEqual(['LOGIN_GAGAL']);
	expect(JSON.stringify(db.data.audit)).not.toContain('rahasia-salah-ketik');
});

test('perubahan pengguna dan peran tercatat dengan nilai sebelum dan sesudah', async () => {
	sebagai('p-admin');
	const id = { params: { path: { id: 'p-pimpinan' } } };

	await ambil(
		api.PUT('/api/pengguna/{id}/peran', {
			...id,
			body: { peran: [{ kode: 'AUDITOR', unitId: 'u-pemda' }] }
		})
	);
	await ambil(api.POST('/api/pengguna/{id}/nonaktifkan', id));
	db.data.pengguna.find((p) => p.id === 'p-auditor')!.status = 'MENUNGGU';
	await ambil(api.POST('/api/pengguna/{id}/tolak', { params: { path: { id: 'p-auditor' } } }));
	db.data.pengguna.find((p) => p.id === 'p-pengelola')!.status = 'MENUNGGU';
	await ambil(
		api.POST('/api/pengguna/{id}/setujui', {
			params: { path: { id: 'p-pengelola' } },
			body: { peran: 'PIMPINAN', unitId: 'u-pemda' }
		})
	);
	const peran = await ambil(
		api.POST('/api/peran', { body: { kode: 'BARU', nama: 'Baru', hak: [] } })
	);
	await ambil(
		api.PUT('/api/peran/{id}', {
			params: { path: { id: peran.id } },
			body: { kode: 'BARU', nama: 'Lain', hak: [] }
		})
	);

	expect(aksiTercatat()).toEqual([
		'PERAN_PENGGUNA_DIUBAH',
		'PENGGUNA_DINONAKTIFKAN',
		'PENGGUNA_DITOLAK',
		'PENGGUNA_DISETUJUI',
		'PERAN_DIBUAT',
		'PERAN_DIUBAH'
	]);
	expect(db.data.audit[0]).toMatchObject({
		pelaku: 'admin@contoh.test',
		objek: 'pengguna',
		objekId: 'p-pimpinan',
		sebelum: { peran: [{ kode: 'PIMPINAN' }] },
		sesudah: { peran: [{ kode: 'AUDITOR' }] }
	});
	expect(db.data.audit[1]).toMatchObject({
		sebelum: { status: 'AKTIF' },
		sesudah: { status: 'NONAKTIF' }
	});
	expect(db.data.audit[5]).toMatchObject({ sebelum: { nama: 'Baru' }, sesudah: { nama: 'Lain' } });
});

test('daftar audit butuh audit:baca', async () => {
	await expect(audit()).rejects.toMatchObject({ status: 401 });
	sebagai('p-pimpinan');
	await expect(audit()).rejects.toMatchObject({ status: 403, kode: 'TIDAK_BERHAK' });
});

test('terbaru lebih dulu, disaring dan berhalaman', async () => {
	// Saringan tanggal memakai Asia/Jakarta, apa pun zona waktu mesinnya.
	vi.stubEnv('TZ', 'America/New_York');
	const baris = (id: string, waktu: string, pelaku: string, aksi: string) => ({
		id,
		waktu,
		pelaku,
		aksi,
		objek: 'pengguna',
		objekId: null,
		sebelum: null,
		sesudah: null,
		ip: '127.0.0.1'
	});
	db.data.audit = [
		baris('1', '2026-01-01T16:59:00Z', 'admin@contoh.test', 'LOGOUT'),
		baris('2', '2026-01-01T17:01:00Z', 'auditor@contoh.test', 'LOGOUT'),
		baris('3', '2026-01-03T05:00:00Z', 'admin@contoh.test', 'LOGIN_BERHASIL')
	];
	sebagai('p-auditor');
	const id = async (query: Query) => (await audit(query)).data.map((a) => a.id);

	await expect(id({})).resolves.toEqual(['3', '2', '1']);
	await expect(id({ dari: '2026-01-02' })).resolves.toEqual(['3', '2']);
	await expect(id({ sampai: '2026-01-02' })).resolves.toEqual(['2', '1']);
	await expect(id({ pelaku: 'ADMIN' })).resolves.toEqual(['3', '1']);
	await expect(id({ aksi: 'LOGOUT' })).resolves.toEqual(['2', '1']);
	await expect(id({ aksi: 'LOG' })).resolves.toEqual([]);
	await expect(id({ cari: 'berhasil' })).resolves.toEqual(['3']);
	await expect(id({ ukuran: 2, halaman: 2 })).resolves.toEqual(['1']);
	await expect(audit({ ukuran: 2 })).resolves.toMatchObject({ total: 3 });
	vi.unstubAllEnvs();
});

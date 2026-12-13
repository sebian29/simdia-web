import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import type { components } from '../../lib/api/schema.d.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => db.reset());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

type Skema = components['schemas'];

const sebagai = (id: string) => (db.data.sesiPenggunaId = id);
const akun = (id: string) => db.data.pengguna.find((p) => p.id === id)!;
const unitId = (id: string) => db.data.unit.find((u) => u.id === id)!;

const buat = (isi: Partial<Skema['UnitInput']> = {}) =>
	ambil(
		api.POST('/api/unit', {
			body: {
				parentId: 'u-dinas-a',
				jenis: 'SUB_UNIT',
				kodeLokasi: '00.01.02',
				nama: 'Bidang Baru',
				punyaGudang: false,
				pejabat: [],
				aktif: true,
				...isi
			}
		})
	);
const ubah = (id: string, body: Skema['UnitUbah']) =>
	ambil(api.PATCH('/api/unit/{id}', { params: { path: { id } }, body }));

/** p-pengguna diberi peran Administrator yang cakupannya hanya Dinas Contoh A. */
function adminDinasA() {
	akun('p-pengguna').peran = [
		{ kode: 'ADMINISTRATOR', unitId: 'u-dinas-a', unitNama: 'Dinas Contoh A' }
	];
	sebagai('p-pengguna');
}

test('tanpa sesi 401, tanpa hak 403, data tidak berubah', async () => {
	await expect(buat()).rejects.toMatchObject({ status: 401 });
	await expect(ubah('u-dinas-a', { nama: 'x' })).rejects.toMatchObject({ status: 401 });

	sebagai('p-pengguna');
	await expect(buat()).rejects.toMatchObject({ status: 403, kode: 'TIDAK_BERHAK' });
	await expect(ubah('u-dinas-a', { nama: 'x' })).rejects.toMatchObject({ status: 403 });
	expect(db.data.unit).toHaveLength(5);
	expect(db.data.audit).toHaveLength(0);
});

test('menambah dan mengubah unit tercatat di audit', async () => {
	sebagai('p-admin');

	const baru = await buat();
	await ubah(baru.id, { nama: 'Bidang Lama', aktif: false });

	expect(unitId(baru.id)).toMatchObject({ nama: 'Bidang Lama', aktif: false, jenis: 'SUB_UNIT' });
	expect(db.data.audit.map((a) => a.aksi)).toEqual(['UNIT_DIBUAT', 'UNIT_DIUBAH']);
	expect(db.data.audit[1]).toMatchObject({
		pelaku: 'admin@contoh.test',
		objekId: baru.id,
		sebelum: { nama: 'Bidang Baru', aktif: true },
		sesudah: { nama: 'Bidang Lama', aktif: false }
	});
});

test('nama unit di akun ikut berubah', async () => {
	sebagai('p-admin');

	await ubah('u-dinas-a', { nama: 'Dinas Pendidikan' });

	expect(akun('p-pengguna').unitNama).toBe('Dinas Pendidikan');
	expect(akun('p-pengguna').peran[0].unitNama).toBe('Dinas Pendidikan');
});

test('isian yang salah ditolak 400', async () => {
	sebagai('p-admin');

	await expect(buat({ nama: ' ', kodeLokasi: '' })).rejects.toMatchObject({
		status: 400,
		errors: { nama: 'Wajib diisi', kodeLokasi: 'Wajib diisi' }
	});
	await expect(buat({ parentId: 'u-tidak-ada' })).rejects.toMatchObject({
		errors: { parentId: expect.any(String) }
	});
	// Pemda hanya punya satu unit puncak.
	await expect(buat({ parentId: null })).rejects.toMatchObject({
		errors: { parentId: expect.any(String) }
	});
	await expect(ubah('u-dinas-a', { parentId: null })).rejects.toMatchObject({ status: 400 });
	await expect(
		buat({ pejabat: [{ jabatan: 'Kepala', nama: '', nip: '1' }] })
	).rejects.toMatchObject({ errors: { 'pejabat[0].nama': 'Wajib diisi' } });
	await expect(ubah('u-dinas-a', { jenis: 'LAIN' as never })).rejects.toMatchObject({
		errors: { jenis: expect.any(String) }
	});
	expect(db.data.unit).toHaveLength(5);
	expect(db.data.audit).toHaveLength(0);
});

test('badan tanpa isian wajib ditolak 400, bukan galat server', async () => {
	sebagai('p-admin');

	await expect(ambil(api.POST('/api/unit', { body: {} as never }))).rejects.toMatchObject({
		status: 400,
		errors: { nama: 'Wajib diisi', kodeLokasi: 'Wajib diisi' }
	});
	expect(db.data.unit).toHaveLength(5);
});

test('unit di bawah induk nonaktif ditolak', async () => {
	sebagai('p-admin');
	await ubah('u-dinas-a', { aktif: false });

	await expect(buat()).rejects.toMatchObject({ errors: { parentId: expect.any(String) } });
});

test('kode lokasi tidak boleh ganda', async () => {
	sebagai('p-admin');

	await expect(buat({ kodeLokasi: '00.02' })).rejects.toMatchObject({
		status: 409,
		kode: 'KODE_GANDA',
		errors: { kodeLokasi: expect.any(String) }
	});
	await expect(ubah('u-dinas-a', { kodeLokasi: '00.02' })).rejects.toMatchObject({
		kode: 'KODE_GANDA'
	});
	await expect(ubah('u-dinas-a', { kodeLokasi: '00.01' })).resolves.toBeTruthy();
});

test('induk tidak boleh diri sendiri atau turunannya', async () => {
	sebagai('p-admin');

	for (const parentId of ['u-dinas-a', 'u-kuasa-a']) {
		await expect(ubah('u-dinas-a', { parentId })).rejects.toMatchObject({
			status: 422,
			kode: 'SIKLUS',
			errors: { parentId: 'Induk tidak boleh berasal dari turunannya' }
		});
	}
	expect(unitId('u-dinas-a').parentId).toBe('u-pemda');
});

test('unit puncak tidak bisa dipindah, diberi induk, atau dinonaktifkan', async () => {
	sebagai('p-admin');

	for (const isi of [{ parentId: 'u-dinas-a' }, { aktif: false }]) {
		await expect(ubah('u-pemda', isi)).rejects.toMatchObject({
			status: 409,
			kode: 'STATUS_TIDAK_SESUAI'
		});
	}
	expect(unitId('u-pemda')).toMatchObject({ parentId: null, aktif: true });

	// Mengirim ulang nilai yang sama bukan perubahan.
	await expect(ubah('u-pemda', { parentId: null, aktif: true, nama: 'Kota' })).resolves.toBeTruthy();
});

describe('administrator bercakupan satu SKPD', () => {
	beforeEach(adminDinasA);

	test('mengubah dan menambah di dalam cakupan', async () => {
		await expect(ubah('u-kuasa-a', { nama: 'UPT Baru' })).resolves.toBeTruthy();
		await expect(buat()).resolves.toBeTruthy();
	});

	test('tidak bisa menulis di luar cakupan', async () => {
		await expect(ubah('u-dinas-b', { nama: 'x' })).rejects.toMatchObject({ status: 403 });
		await expect(buat({ parentId: 'u-dinas-b' })).rejects.toMatchObject({ status: 403 });
		expect(unitId('u-dinas-b').nama).toBe('Dinas Contoh B');
		expect(db.data.audit).toHaveLength(0);
	});

	test('memindahkan perlu cakupan atas induk lama dan induk baru', async () => {
		// Induk baru di luar cakupan.
		await expect(ubah('u-kuasa-a', { parentId: 'u-dinas-b' })).rejects.toMatchObject({
			status: 403
		});
		// Induk lama di luar cakupan.
		await expect(ubah('u-dinas-a', { parentId: 'u-kuasa-a' })).rejects.toMatchObject({
			kode: 'SIKLUS'
		});
		await expect(ubah('u-dinas-a', { parentId: 'u-dinas-b' })).rejects.toMatchObject({
			status: 403
		});
		// Keduanya di dalam cakupan.
		const baru = await buat();
		await expect(ubah(baru.id, { parentId: 'u-kuasa-a' })).resolves.toMatchObject({
			parentId: 'u-kuasa-a'
		});
	});

	test('unit yang tidak ada dibalas 404', async () => {
		await expect(ubah('u-tidak-ada', { nama: 'x' })).rejects.toMatchObject({ status: 404 });
	});
});

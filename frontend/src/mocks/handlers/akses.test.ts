import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import type { components } from '../../lib/api/schema.d.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';
import { bolehGantiPeran, hakEfektif, unitDiizinkan } from './akses.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => db.reset());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const sebagai = (id: string) => (db.data.sesiPenggunaId = id);
const akun = (id: string) => db.data.pengguna.find((p) => p.id === id)!;
const unit = (id: string) => db.data.unit.find((u) => u.id === id)!;
const beriPeran = (id: string, kode: string, unitId: string) =>
	(akun(id).peran = [{ kode, unitId, unitNama: unit(unitId).nama }]);
const ubahUnit = (id: string, body: components['schemas']['UnitUbah']) =>
	ambil(api.PATCH('/api/unit/{id}', { params: { path: { id } }, body }));

test('kodefikasi:kelola hanya berlaku dari peran di unit puncak', async () => {
	beriPeran('p-pengguna', 'ADMINISTRATOR', 'u-dinas-a');
	sebagai('p-pengguna');

	expect(hakEfektif(akun('p-pengguna'))).not.toContain('kodefikasi:kelola');
	expect(hakEfektif(akun('p-admin'))).toContain('kodefikasi:kelola');
	await expect(
		ambil(api.POST('/api/kode-barang', { body: { parentId: null, kode: '2', nama: 'x' } }))
	).rejects.toMatchObject({ status: 403, kode: 'TIDAK_BERHAK' });
	await expect(
		ambil(
			api.PATCH('/api/kode-barang/{id}', {
				params: { path: { id: 'kb-1' } },
				body: { aktif: false }
			})
		)
	).rejects.toMatchObject({ status: 403 });
	expect(db.data.audit).toHaveLength(0);
});

describe('peran di unit nonaktif', () => {
	test.each([
		['unitnya sendiri', 'u-kuasa-a'],
		['induk di atasnya', 'u-dinas-a']
	])('tidak memberi hak apa pun bila %s nonaktif', async (_nama, nonaktif) => {
		unit(nonaktif).aktif = false;
		sebagai('p-pembantu');

		expect(hakEfektif(akun('p-pembantu'))).toEqual([]);
		await expect(ambil(api.GET('/api/barang'))).rejects.toMatchObject({ status: 403 });
		await expect(ambil(api.GET('/api/auth/saya'))).resolves.toMatchObject({ hak: [] });
	});

	test('peran lain di unit aktif tetap berlaku', () => {
		akun('p-pembantu').peran.push({ kode: 'PIMPINAN', unitId: 'u-dinas-b', unitNama: '' });
		unit('u-kuasa-a').aktif = false;

		expect([...unitDiizinkan(akun('p-pembantu'), 'barang:baca')].sort()).toEqual([
			'u-dinas-b',
			'u-kuasa-b'
		]);
	});

	test('admin di atasnya tetap mencakup unit itu dan bisa mengaktifkannya lagi', async () => {
		beriPeran('p-pengguna', 'ADMINISTRATOR', 'u-dinas-a');
		unit('u-kuasa-a').aktif = false;
		sebagai('p-pengguna');

		expect(unitDiizinkan(akun('p-pengguna'), 'unit:kelola').has('u-kuasa-a')).toBe(true);
		await expect(ubahUnit('u-kuasa-a', { aktif: true })).resolves.toMatchObject({ aktif: true });
	});

	test('pengelola yang lebih lemah tidak bisa mengambil alih akunnya', async () => {
		db.data.peran.push({ id: 'r-x', kode: 'PENGELOLA_AKUN', nama: 'x', hak: ['pengguna:kelola'] });
		beriPeran('p-pengguna', 'PENGELOLA_AKUN', 'u-dinas-a');
		beriPeran('p-pembantu', 'ADMINISTRATOR', 'u-kuasa-a');
		unit('u-kuasa-a').aktif = false;
		sebagai('p-pengguna');
		const path = { id: 'p-pembantu' };

		await expect(
			ambil(api.POST('/api/pengguna/{id}/nonaktifkan', { params: { path } }))
		).rejects.toMatchObject({ status: 403 });
		await expect(
			ambil(api.PUT('/api/pengguna/{id}/peran', { params: { path }, body: { peran: [] } }))
		).rejects.toMatchObject({ status: 403 });
		expect(akun('p-pembantu')).toMatchObject({ status: 'AKTIF', peran: [{ kode: 'ADMINISTRATOR' }] });
		// Pencabutan perannya juga dinilai dari seluruh isi peran.
		expect(bolehGantiPeran(akun('p-pengguna'), akun('p-pembantu').peran, [])).toBe(false);
	});
});

describe('menonaktifkan unit tidak boleh mengunci pelaku sendiri', () => {
	beforeEach(() => {
		beriPeran('p-pengguna', 'ADMINISTRATOR', 'u-dinas-a');
		sebagai('p-pengguna');
	});

	test('unit tempat peran pelaku berada ditolak 422', async () => {
		await expect(ubahUnit('u-dinas-a', { aktif: false })).rejects.toMatchObject({
			status: 422,
			kode: 'MENGUNCI_DIRI',
			message: expect.stringContaining('administrator di unit atasnya')
		});
		expect(unit('u-dinas-a').aktif).toBe(true);
		expect(db.data.audit).toHaveLength(0);
	});

	test('unit di bawahnya boleh', async () => {
		await expect(ubahUnit('u-kuasa-a', { aktif: false })).resolves.toMatchObject({ aktif: false });
	});

	test('boleh bila hak yang sama juga datang dari atas', async () => {
		akun('p-pengguna').peran.push({ kode: 'ADMINISTRATOR', unitId: 'u-pemda', unitNama: '' });

		await expect(ubahUnit('u-dinas-a', { aktif: false })).resolves.toMatchObject({ aktif: false });
	});
});

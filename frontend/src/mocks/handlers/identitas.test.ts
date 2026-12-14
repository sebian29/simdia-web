import { beforeAll, beforeEach, expect, test } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';
import { sebagai } from '../uji.ts';

beforeAll(() => {
	server.listen({ onUnhandledFrame: 'error' });
	return () => server.close();
});

beforeEach(() => db.reset());

const lihat = () => ambil(api.GET('/api/identitas'));
const simpan = async (ubahan: object) =>
	ambil(api.PUT('/api/identitas', { body: { ...(await lihat()), ...ubahan } }));

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

test('identitas terbuka tanpa masuk', async () => {
	sebagai(null);
	expect((await lihat()).namaAplikasi).toBe('SIMDIA');
});

test('administrator mengganti nama dan logo', async () => {
	sebagai('p-admin');
	await simpan({ namaAplikasi: ' SIMBPHP ', logoSitus: PNG, logoLaporan: PNG });
	expect(await lihat()).toMatchObject({
		namaAplikasi: 'SIMBPHP',
		logoSitus: PNG,
		logoLaporan: PNG,
		latarMasuk: null
	});
	expect(db.data.audit.at(-1)).toMatchObject({
		aksi: 'IDENTITAS_DIUBAH',
		sesudah: { logoSitus: true, latarMasuk: false }
	});
});

test('selain administrator ditolak', async () => {
	sebagai('p-pengguna');
	await expect(simpan({ namaAplikasi: 'Lain' })).rejects.toMatchObject({ status: 403 });
});

test.each([
	['namaAplikasi', '  '],
	['logoSitus', 'data:image/svg+xml;base64,PHN2Zz4='],
	['logoLaporan', 'https://contoh.test/logo.png'],
	['latarMasuk', `data:image/png;base64,${'A'.repeat(1_500_000)}`]
])('isian %s yang tidak sah ditolak', async (isian, nilai) => {
	sebagai('p-admin');
	await expect(simpan({ [isian]: nilai })).rejects.toMatchObject({
		status: 400,
		errors: { [isian]: expect.any(String) }
	});
});

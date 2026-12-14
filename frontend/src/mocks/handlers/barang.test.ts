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
const simpul = (kode: string) => db.data.kodeBarang.find((k) => k.kode === kode)!;

const anak = (parentId?: string) =>
	ambil(api.GET('/api/kode-barang', { params: { query: { parentId } } }));
const buatKode = (body: Skema['KodeBarangInput']) =>
	ambil(api.POST('/api/kode-barang', { body }));
const ubahKode = (id: string, body: Skema['KodeBarangUbah']) =>
	ambil(api.PATCH('/api/kode-barang/{id}', { params: { path: { id } }, body }));

const HVS = 'kb-1.1.7.01.03.02.001';
const buat = (isi: Partial<Skema['BarangInput']> = {}) =>
	ambil(
		api.POST('/api/barang', {
			body: { kodeBarangId: HVS, nama: 'Kertas F4', satuanDasar: 'rim', satuan: [], ...isi }
		})
	);
const ubah = (id: string, body: Skema['BarangUbah']) =>
	ambil(api.PATCH('/api/barang/{id}', { params: { path: { id } }, body }));

describe('kodefikasi', () => {
	test('anak langsung urut kode, tanpa parentId berarti akar', async () => {
		sebagai('p-pengguna');

		await expect(anak()).resolves.toMatchObject([{ kode: '1', punyaAnak: true, level: 1 }]);
		const enam = await anak('kb-1.1.7.01.03.01');
		expect(enam.map((k) => k.kode)).toEqual(['1.1.7.01.03.01.001', '1.1.7.01.03.01.002']);
		expect(enam[0].punyaAnak).toBe(false);
	});

	test('pemilih barang hanya menerima kode tingkat 7 aktif di bawah 1.1.7', async () => {
		sebagai('p-pengguna');
		const pilihan = (cari?: string) =>
			ambil(api.GET('/api/kode-barang', { params: { query: { untukBarang: true, cari } } }));

		const semua = await pilihan();
		expect(semua.length).toBeGreaterThan(0);
		expect(semua.every((k) => k.level === 7 && k.kode.startsWith('1.1.7.'))).toBe(true);
		expect((await pilihan('HVS')).map((k) => k.id)).toContain(HVS);
		expect(await pilihan('persediaan')).toEqual([]);

		// Induk nonaktif menyembunyikan seluruh cabangnya.
		simpul('1.1.7.01.03.02').aktif = false;
		expect((await pilihan('HVS')).map((k) => k.id)).not.toContain(HVS);
	});

	test('tanpa sesi 401, tanpa hak ubah 403', async () => {
		await expect(anak()).rejects.toMatchObject({ status: 401 });

		sebagai('p-pengguna');
		await expect(buatKode({ parentId: null, kode: '2', nama: 'x' })).rejects.toMatchObject({
			status: 403
		});
		await expect(ubahKode('kb-1', { nama: 'x' })).rejects.toMatchObject({ status: 403 });
		expect(db.data.audit).toHaveLength(0);
	});

	test('menambah simpul: level dari induk, tercatat di audit', async () => {
		sebagai('p-admin');

		const baru = await buatKode({
			parentId: 'kb-1.1.7.01.03.02',
			kode: '1.1.7.01.03.02.002',
			nama: 'Berbagai Kertas'
		});

		expect(baru).toMatchObject({ level: 7, aktif: true, punyaAnak: false });
		expect(db.data.audit).toMatchObject([{ aksi: 'KODE_BARANG_DIBUAT', objekId: baru.id }]);
	});

	test('kode harus melanjutkan kode induk dan tidak ganda', async () => {
		sebagai('p-admin');
		const parentId = 'kb-1.1.7.01.03.02';

		for (const kode of ['1.1.7.01.03.01.009', '1.1.7.01.03.02', '1.1.7.01.03.02.a', '2']) {
			await expect(buatKode({ parentId, kode, nama: 'x' })).rejects.toMatchObject({
				status: 400,
				errors: { kode: expect.any(String) }
			});
		}
		await expect(
			buatKode({ parentId, kode: '1.1.7.01.03.02.001', nama: 'x' })
		).rejects.toMatchObject({ status: 409, kode: 'KODE_GANDA' });
		await expect(buatKode({ parentId: HVS, kode: `${simpul('1.1.7.01.03.02.001').kode}.1`, nama: 'x' }))
			.rejects.toMatchObject({ errors: { parentId: expect.any(String) } });
		await expect(buatKode({ parentId, kode: '1.1.7.01.03.02.003', nama: ' ' })).rejects.toMatchObject(
			{ errors: { nama: 'Wajib diisi' } }
		);
		expect(db.data.audit).toHaveLength(0);
	});

	test('nama dan status boleh diubah, kode yang sudah dipakai tidak', async () => {
		sebagai('p-admin');

		await expect(ubahKode(HVS, { nama: 'Kertas', aktif: false })).resolves.toMatchObject({
			nama: 'Kertas',
			aktif: false
		});
		// Punya barang.
		await expect(ubahKode(HVS, { kode: '1.1.7.01.03.02.009' })).rejects.toMatchObject({
			status: 409,
			kode: 'STATUS_TIDAK_SESUAI'
		});
		// Punya turunan.
		await expect(ubahKode('kb-1.1.7', { kode: '1.1.8' })).rejects.toMatchObject({
			kode: 'STATUS_TIDAK_SESUAI'
		});
		const baru = await buatKode({ parentId: 'kb-1.1', kode: '1.1.8', nama: 'Lain' });
		await expect(ubahKode(baru.id, { kode: '1.1.9' })).resolves.toMatchObject({ kode: '1.1.9' });
		await expect(ubahKode('kb-tidak-ada', { nama: 'x' })).rejects.toMatchObject({ status: 404 });
	});
});

describe('barang', () => {
	test('tanpa sesi 401, hanya baca tidak boleh mengubah', async () => {
		await expect(buat()).rejects.toMatchObject({ status: 401 });

		sebagai('p-pimpinan');
		await expect(ambil(api.GET('/api/barang'))).resolves.toMatchObject({ total: 4 });
		await expect(buat()).rejects.toMatchObject({ status: 403 });
		await expect(ubah('b-hvs', { nama: 'x' })).rejects.toMatchObject({ status: 403 });
		expect(db.data.audit).toHaveLength(0);
	});

	test('daftar bisa dicari, satu barang bisa diambil', async () => {
		sebagai('p-pengguna');

		await expect(
			ambil(api.GET('/api/barang', { params: { query: { cari: 'pulpen' } } }))
		).resolves.toMatchObject({ total: 1, data: [{ id: 'b-pulpen' }] });
		await expect(
			ambil(api.GET('/api/barang/{id}', { params: { path: { id: 'b-hvs' } } }))
		).resolves.toMatchObject({ nama: 'Kertas HVS A4 70 gram' });
		await expect(
			ambil(api.GET('/api/barang/{id}', { params: { path: { id: 'x' } } }))
		).rejects.toMatchObject({ status: 404 });
	});

	test('NUSP berurut per kode barang, faktor dinormalkan', async () => {
		sebagai('p-pengguna');

		const dua = await buat({ satuan: [{ satuan: ' box ', faktor: '12' }] });
		const tiga = await buat({ nama: 'Kertas A3' });
		const lain = await buat({ kodeBarangId: 'kb-1.1.7.01.03.01.001' });

		expect(dua).toMatchObject({
			kode: '1.1.7.01.03.02.001',
			nusp: '0002',
			satuan: [{ satuan: 'box', faktor: '12.00' }]
		});
		expect(tiga.nusp).toBe('0003');
		expect(lain.nusp).toBe('0002');
		expect(db.data.audit).toHaveLength(3);
		expect(db.data.audit[0]).toMatchObject({ aksi: 'BARANG_DIBUAT', objekId: dua.id });
	});

	test('hanya di bawah simpul level 7 aktif berawalan 1.1.7', async () => {
		sebagai('p-admin');
		let induk: string | null = null;
		for (const [i, kode] of ['2', '2.1', '2.1.7', '2.1.7.01', '2.1.7.01.01', '2.1.7.01.01.01',
			'2.1.7.01.01.01.001'].entries()) {
			const baru: Skema['KodeBarang'] = await buatKode({ parentId: induk, kode, nama: `S${i}` });
			induk = baru.id;
		}

		for (const kodeBarangId of [induk!, 'kb-1.1.7.01.03.02', 'kb-tidak-ada']) {
			await expect(buat({ kodeBarangId })).rejects.toMatchObject({
				status: 400,
				errors: { kodeBarangId: expect.any(String) }
			});
		}
		// Simpul di atasnya nonaktif berarti seluruh cabangnya tidak dipakai.
		await ubahKode('kb-1.1.7.01', { aktif: false });
		await expect(buat()).rejects.toMatchObject({ errors: { kodeBarangId: expect.any(String) } });
		expect(db.data.barang).toHaveLength(4);
	});

	test('isian dan konversi yang salah ditolak', async () => {
		sebagai('p-pengguna');

		await expect(buat({ nama: '', satuanDasar: ' ' })).rejects.toMatchObject({
			errors: { nama: 'Wajib diisi', satuanDasar: 'Wajib diisi' }
		});
		for (const faktor of ['0', '0.00', '-2', 'dua']) {
			await expect(buat({ satuan: [{ satuan: 'box', faktor }] })).rejects.toMatchObject({
				status: 400,
				errors: { 'satuan[0].faktor': expect.any(String) }
			});
		}
		await expect(
			buat({
				satuan: [
					{ satuan: 'RIM', faktor: '2' },
					{ satuan: 'box', faktor: '5' },
					{ satuan: 'Box', faktor: '6' }
				]
			})
		).rejects.toMatchObject({
			errors: {
				'satuan[0].satuan': expect.any(String),
				'satuan[2].satuan': expect.any(String)
			}
		});
		await expect(ubah('b-hvs', { satuan: [{ satuan: 'box', faktor: '0' }] })).rejects.toMatchObject(
			{ status: 400 }
		);
		expect(db.data.barang).toHaveLength(4);
		expect(db.data.audit).toHaveLength(0);
	});

	test('mengubah barang tercatat di audit', async () => {
		sebagai('p-pengguna');

		await ubah('b-tinta', { nama: 'Tinta hitam', satuanDasar: 'pcs' });

		expect(db.data.audit).toMatchObject([
			{
				aksi: 'BARANG_DIUBAH',
				sebelum: { nama: 'Tinta printer hitam', satuanDasar: 'botol' },
				sesudah: { nama: 'Tinta hitam', satuanDasar: 'pcs' }
			}
		]);
	});

	test('satuan dasar tidak bisa diubah setelah ada transaksi', async () => {
		sebagai('p-admin');
		db.data.transaksi.push({ item: [{ barangId: 'b-tinta' }] } as Skema['Transaksi']);

		await expect(ubah('b-tinta', { satuanDasar: 'pcs' })).rejects.toMatchObject({
			status: 422,
			kode: 'SATUAN_DASAR_TERPAKAI',
			errors: { satuanDasar: expect.any(String) }
		});
		await expect(ubah('b-tinta', { nama: 'Tinta', satuanDasar: 'botol' })).resolves.toBeTruthy();
		await expect(ubah('b-map', { satuanDasar: 'pcs' })).resolves.toBeTruthy();
	});

	test('barang yang sudah bertransaksi hanya diubah pengelola barang di unit puncak', async () => {
		// Transaksi batal pun membuat barangnya sudah terpakai.
		db.data.transaksi.push({ status: 'BATAL', item: [{ barangId: 'b-tinta' }] } as Skema['Transaksi']);
		const bolehUbah = async () => {
			const { data } = await ambil(api.GET('/api/barang', { params: { query: {} } }));
			return Object.fromEntries(data.map((b) => [b.id, b.bolehUbah]));
		};

		sebagai('p-pengguna');
		await expect(ubah('b-tinta', { nama: 'Tinta' })).rejects.toMatchObject({
			status: 403,
			kode: 'TIDAK_BERHAK',
			message: expect.stringContaining('unit puncak')
		});
		expect(db.data.audit).toHaveLength(0);
		await expect(bolehUbah()).resolves.toMatchObject({ 'b-tinta': false, 'b-map': true });
		await expect(ubah('b-map', { nama: 'Map' })).resolves.toMatchObject({ bolehUbah: true });

		sebagai('p-pimpinan');
		await expect(bolehUbah()).resolves.toMatchObject({ 'b-tinta': false, 'b-map': false });

		sebagai('p-admin');
		await expect(bolehUbah()).resolves.toMatchObject({ 'b-tinta': true, 'b-map': true });
		await expect(ubah('b-tinta', { nama: 'Tinta' })).resolves.toMatchObject({
			nama: 'Tinta',
			bolehUbah: true
		});
		expect(db.data.barang.find((b) => b.id === 'b-tinta')).not.toHaveProperty('bolehUbah');
	});
});

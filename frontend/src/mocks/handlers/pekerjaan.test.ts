import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import type { components } from '../../lib/api/schema.d.ts';
import { ANGKA_TERPOTONG, KOLOM_BARANG, teksSel } from '../../lib/lembarData.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';
import { beli, sebagai } from '../uji.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
	db.reset();
	sebagai('p-pengguna');
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

type Input = components['schemas']['PekerjaanInput'];

const mulai = (body: Input) => ambil(api.POST('/api/pekerjaan', { body }));
const daftar = () => ambil(api.GET('/api/pekerjaan'));
const hasil = (id: string) =>
	ambil(api.GET('/api/pekerjaan/{id}/hasil', { params: { path: { id } } }));

async function selesai(id: string) {
	for (let n = 0; n < 200; n++) {
		const p = (await daftar()).find((x) => x.id === id)!;
		if (p.status !== 'BERJALAN') return p;
		await new Promise((r) => setTimeout(r, 20));
	}
	throw new Error('tidak selesai');
}

const jalankan = async (body: Input) => selesai((await mulai(body)).id);

const PULPEN = '1.1.7.01.03.01.001';

describe('barang', () => {
	test('impor menambah, memperbarui, melewati yang sama, dan mencatat baris yang gagal', async () => {
		const p = await jalankan({
			jenis: 'IMPOR_BARANG',
			baris: [
				KOLOM_BARANG,
				[PULPEN, '', 'Pensil 2B', 'pcs', 'box=12'],
				[PULPEN, '0001', 'Pulpen', 'pcs', 'box=12.00'],
				['', '', '', '', ''],
				['9.9.9', '', 'Salah kode', 'pcs', ''],
				[PULPEN, '', 'Salah satuan', 'gentong', ''],
				[PULPEN, '', 'Salah konversi', 'pcs', 'box dua belas']
			]
		});

		expect(p).toMatchObject({ status: 'SELESAI', total: 5, diproses: 5, baru: 1, gagal: 3 });
		// Nomor baris mengikuti lembar, termasuk judul dan baris kosong.
		expect(p.galat.map((g) => g.baris)).toEqual([5, 6, 7]);
		const pensil = db.data.barang.find((b) => b.nama === 'Pensil 2B');
		expect(pensil).toMatchObject({ nusp: '0002', satuan: [{ satuan: 'box', faktor: '12.00' }] });
	});

	test('hasil ekspor bisa diimpor lagi tanpa menggandakan barang', async () => {
		const ekspor = await jalankan({ jenis: 'EKSPOR_BARANG' });
		const berkas = await hasil(ekspor.id);
		expect(berkas.kolom).toEqual(KOLOM_BARANG);
		expect(berkas.baris).toHaveLength(db.data.barang.length);

		const jumlah = db.data.barang.length;
		const p = await jalankan({ jenis: 'IMPOR_BARANG', baris: [berkas.kolom, ...berkas.baris] });

		expect(p).toMatchObject({ status: 'SELESAI', baru: 0, diubah: 0, gagal: 0 });
		expect(db.data.barang).toHaveLength(jumlah);
	});

	test('barang bertransaksi tidak bisa diubah pengurus unit lewat impor', async () => {
		await beli('BL-1', '2026-03-01', '1', '100');

		const p = await jalankan({
			jenis: 'IMPOR_BARANG',
			baris: [[PULPEN, '0001', 'Pulpen biru', 'pcs', 'box=12']]
		});

		expect(p).toMatchObject({ gagal: 1, diubah: 0 });
		expect(db.data.barang.find((b) => b.id === 'b-pulpen')!.nama).toBe('Pulpen');
	});

	test('banyak baris diproses bertahap; yang dibatalkan berhenti di tengah', async () => {
		const baris = Array.from({ length: 1000 }, (_, i) => [PULPEN, '', `Barang ${i}`, 'pcs', '']);
		const awal = await mulai({ jenis: 'IMPOR_BARANG', baris });
		expect(awal).toMatchObject({ status: 'BERJALAN', total: 1000, diproses: 0 });
		await expect(mulai({ jenis: 'IMPOR_BARANG', baris })).rejects.toMatchObject({ status: 409 });

		await ambil(api.POST('/api/pekerjaan/{id}/batalkan', { params: { path: { id: awal.id } } }));
		await new Promise((r) => setTimeout(r, 120));

		const p = (await daftar())[0];
		expect(p.status).toBe('DIBATALKAN');
		expect(p.baru).toBeLessThan(1000);
	});

	test('hak impor dan pemilik proses dijaga', async () => {
		const p = await jalankan({ jenis: 'EKSPOR_BARANG' });
		sebagai('p-auditor');
		await expect(mulai({ jenis: 'IMPOR_BARANG', baris: [['x']] })).rejects.toMatchObject({
			status: 403
		});
		expect(await daftar()).toEqual([]);
		await expect(hasil(p.id)).rejects.toMatchObject({ status: 404 });
	});
});

describe('unit kerja', () => {
	const orang = ['Kepala Uji', 'Pengguna Barang', '123456789', 'Urus Uji', 'Pengurus Barang', '987'];

	test('impor menambah OPD lalu sub unitnya walau urutan barisnya terbalik', async () => {
		sebagai('p-admin');
		const p = await jalankan({
			jenis: 'IMPOR_UNIT',
			baris: [
				['1', '01', '01', '01', 'Sub Uji', '', '', '', '', '', ''],
				['1', '01', '01', '00', 'Dinas Uji', ...orang]
			]
		});

		expect(p).toMatchObject({ status: 'SELESAI', baru: 2, gagal: 0 });
		const opd = db.data.unit.find((u) => u.kodeLokasi === '1.01.01.00')!;
		expect(opd).toMatchObject({ jenis: 'PENGGUNA', bidangKode: '1.01', parentId: 'u-pemda' });
		expect(opd.pejabat.map((x) => x.nama)).toEqual(['Kepala Uji', 'Urus Uji']);
		expect(db.data.unit.find((u) => u.kodeLokasi === '1.01.01.01')!.parentId).toBe(opd.id);

		// Impor ulang tidak menggandakan; format tanpa kolom sub juga diterima.
		const ulang = await jalankan({
			jenis: 'IMPOR_UNIT',
			baris: [['1', '01', '01', 'Dinas Uji Baru', ...orang]]
		});
		expect(ulang).toMatchObject({ baru: 0, diubah: 1 });
	});

	test('NIP yang tersimpan sebagai angka ditolak, begitu juga bidang tak dikenal', async () => {
		sebagai('p-admin');
		expect(teksSel(900000000000000000)).toBe(ANGKA_TERPOTONG);
		const p = await jalankan({
			jenis: 'IMPOR_UNIT',
			baris: [
				['1', '01', '01', '00', 'Dinas Uji', 'A', 'B', ANGKA_TERPOTONG, '', '', ''],
				['9', '09', '01', '00', 'Dinas Lain', '', '', '', '', '', '']
			]
		});

		expect(p).toMatchObject({ gagal: 2, baru: 0 });
	});

	test('impor unit hanya untuk pengelola unit di puncak', async () => {
		await expect(mulai({ jenis: 'IMPOR_UNIT', baris: [['1']] })).rejects.toMatchObject({
			status: 403
		});
	});
});

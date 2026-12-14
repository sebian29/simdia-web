import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';
import { beli, buka, opnameSah, salur, sebagai, tutup } from '../uji.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-15T05:00:00Z') });
	db.reset();
	sebagai('p-pengguna');
});
afterEach(() => {
	server.resetHandlers();
	vi.useRealTimers();
});
afterAll(() => server.close());

const ajukan = (tahun = 2026, unitId = 'u-dinas-a') =>
	ambil(api.POST('/api/tutup-buku', { body: { unitId, tahun } }));
const langkah = (aksi: 'setujui' | 'sahkan', id: string) =>
	ambil(api.POST(`/api/tutup-buku/{id}/${aksi}`, { params: { path: { id } } }));
const tolak = (id: string, alasan: string) =>
	ambil(api.POST('/api/tutup-buku/{id}/tolak', { params: { path: { id } }, body: { alasan } }));
const lihat = (id: string) => ambil(api.GET('/api/tutup-buku/{id}', { params: { path: { id } } }));
const syarat = (tahun = 2026) =>
	ambil(api.GET('/api/tutup-buku/syarat', { params: { query: { unitId: 'u-dinas-a', tahun } } }));

/** Opname sah lalu semester ditutup oleh Pengelola. */
async function tutupSemester(semester: 1 | 2, tahun = 2026) {
	sebagai('p-pengguna');
	await opnameSah(
		{ semester, tahun, tanggal: semester === 1 ? `${tahun}-06-30` : `${tahun}-12-31` },
		{},
		`BA-${tahun}-${semester}`
	);
	sebagai('p-pengelola');
	await tutup('u-dinas-a', semester, tahun);
	sebagai('p-pengguna');
}

async function siap() {
	await beli('BL-1', '2026-02-01', '10', '1000');
	await beli('BL-2', '2026-03-01', '10', '1500');
	await salur('KL-1', '2026-04-01', '4');
	await tutupSemester(1);
	await tutupSemester(2);
}

describe('pengajuan', () => {
	test('ditolak selama kedua semester belum ditutup', async () => {
		await beli('BL-1', '2026-02-01', '10', '1000');
		await tutupSemester(1);

		expect((await syarat()).kurang).toEqual(['Semester II 2026 belum ditutup']);
		await expect(ajukan()).rejects.toMatchObject({
			status: 422,
			kode: 'TUTUP_BUKU_BELUM_SIAP'
		});
	});

	test('tahun sebelumnya yang berisi dokumen harus disahkan dulu', async () => {
		await beli('BL-0', '2025-05-01', '1', '900');
		await siap();

		expect((await syarat()).kurang).toEqual(['Tutup buku 2025 belum disahkan']);
	});

	test('menyimpan potret saldo per barang dan lapisan harga', async () => {
		await siap();

		const t = await ajukan();

		expect(t).toMatchObject({
			status: 'MENUNGGU_PENGGUNA',
			jumlahBarang: 1,
			nilai: '21000.00',
			tindakan: []
		});
		expect((await lihat(t.id)).saldo).toMatchObject([
			{
				barangNama: 'Pulpen',
				qty: '16.00',
				nilai: '21000.00',
				lapisan: [
					{ lapisanDokumen: 'BL-1', qtyDasar: '6.00', nilai: '6000.00' },
					{ lapisanDokumen: 'BL-2', qtyDasar: '10.00', nilai: '15000.00' }
				]
			}
		]);
		await expect(ajukan()).rejects.toMatchObject({ status: 409 });
	});

	test('perlu hak ajukan pada unitnya', async () => {
		sebagai('p-pimpinan');
		await expect(ajukan()).rejects.toMatchObject({ status: 403 });
		sebagai('p-pembantu');
		await expect(ajukan()).rejects.toMatchObject({ status: 403 });
	});
});

describe('persetujuan berjenjang', () => {
	test('Pengguna Barang menyetujui lalu Pengelola mengesahkan, berurutan', async () => {
		await siap();
		const { id } = await ajukan();

		sebagai('p-pengelola');
		await expect(langkah('sahkan', id)).rejects.toMatchObject({ status: 409 });
		await expect(langkah('setujui', id)).rejects.toMatchObject({ status: 403 });

		sebagai('p-pimpinan');
		await expect(lihat(id)).resolves.toMatchObject({ tindakan: ['setujui', 'tolak'] });
		await expect(langkah('setujui', id)).resolves.toMatchObject({
			status: 'MENUNGGU_PENGELOLA',
			tindakan: []
		});
		await expect(langkah('sahkan', id)).rejects.toMatchObject({ status: 403 });

		sebagai('p-pengelola');
		const sah = await langkah('sahkan', id);
		expect(sah.status).toBe('DISAHKAN');
		expect(sah.riwayat.map((r) => r.aksi)).toEqual(['DIAJUKAN', 'DISETUJUI', 'DISAHKAN']);
		await expect(langkah('sahkan', id)).rejects.toMatchObject({ status: 409 });
	});

	test('pengaju tidak bisa menyetujui pengajuannya sendiri walau berhak', async () => {
		await siap();
		db.data.pengguna
			.find((p) => p.id === 'p-pengguna')!
			.peran.push({ kode: 'PIMPINAN', unitId: 'u-dinas-a', unitNama: 'Dinas Contoh A' });
		const { id } = await ajukan();

		await expect(langkah('setujui', id)).rejects.toMatchObject({ status: 403 });
	});

	test('tolak wajib beralasan, lalu boleh diajukan lagi dengan riwayat utuh', async () => {
		await siap();
		const { id } = await ajukan();
		sebagai('p-pimpinan');

		await expect(tolak(id, ' ')).rejects.toMatchObject({ status: 400 });
		await expect(tolak(id, 'Cek ulang stok')).resolves.toMatchObject({ status: 'DITOLAK' });

		sebagai('p-pengguna');
		const lagi = await ajukan();
		expect(lagi.id).toBe(id);
		expect(lagi.riwayat.map((r) => [r.aksi, r.catatan])).toEqual([
			['DIAJUKAN', undefined],
			['DITOLAK', 'Cek ulang stok'],
			['DIAJUKAN', undefined]
		]);
	});

	test('selama diajukan dan sesudah disahkan semester tidak bisa dibuka; sesudah ditolak bisa', async () => {
		await siap();
		const { id } = await ajukan();

		sebagai('p-pengelola');
		await expect(buka('u-dinas-a', 2)).rejects.toMatchObject({
			status: 409,
			kode: 'STATUS_TIDAK_SESUAI'
		});

		sebagai('p-pimpinan');
		await tolak(id, 'Ulangi');
		sebagai('p-pengelola');
		await expect(buka('u-dinas-a', 2)).resolves.toMatchObject({ status: 'TERBUKA' });
	});

	test('saldo yang disahkan menjadi saldo awal tahun berikutnya', async () => {
		await siap();
		const { id } = await ajukan();
		sebagai('p-pimpinan');
		await langkah('setujui', id);
		sebagai('p-pengelola');
		await langkah('sahkan', id);

		sebagai('p-pengguna');
		const awal = await ambil(
			api.GET('/api/laporan/{jenis}', {
				params: {
					path: { jenis: 'mutasi' },
					query: { unitId: 'u-kuasa-a', dari: '2027-01-01', sampai: '2027-01-15' }
				}
			})
		);
		const dinas = await ambil(
			api.GET('/api/laporan/{jenis}', {
				params: {
					path: { jenis: 'mutasi' },
					query: { unitId: 'u-dinas-a', dari: '2027-01-01', sampai: '2027-01-15' }
				}
			})
		);
		expect(awal).toMatchObject({ baris: [] });
		expect((dinas as { total: string[] }).total[2]).toBe((await lihat(id)).nilai);
	});
});

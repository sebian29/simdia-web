import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T05:00:00Z') });
	db.reset();
	db.data.sesiPenggunaId = 'p-pengguna';
});
afterEach(() => {
	server.resetHandlers();
	vi.useRealTimers();
});
afterAll(() => server.close());

const catat = (jenis: 'PEMBELIAN' | 'PENYALURAN', tanggal: string, qty: string, harga?: string) =>
	ambil(
		api.POST('/api/transaksi', {
			params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
			body: {
				jenis,
				tanggal,
				unitId: 'u-dinas-a',
				nomorDokumen: `${jenis}-${tanggal}-${qty}`,
				...(jenis === 'PENYALURAN' ? { penerima: 'Bidang Umum' } : {}),
				item: [{ barangId: 'b-pulpen', satuan: 'pcs', qty, ...(harga ? { hargaSatuan: harga } : {}) }],
				biaya: []
			}
		})
	);

const stok = (query: { unitId?: string; barangId?: string; tanggal?: string }) =>
	ambil(api.GET('/api/stok', { params: { query } }));

test('sisa stok per lapisan harga, menurut tanggal', async () => {
	await catat('PEMBELIAN', '2026-03-01', '10.00', '5200.00');
	await catat('PEMBELIAN', '2026-04-01', '10.00', '5500.00');
	await catat('PENYALURAN', '2026-05-01', '12.00');

	const kini = await stok({ unitId: 'u-dinas-a', barangId: 'b-pulpen' });
	expect(kini.data).toHaveLength(1);
	expect(kini.data[0]).toMatchObject({ qty: '8.00', nilai: '44000.00', satuanDasar: 'pcs' });
	expect(kini.data[0].lapisan).toEqual([
		expect.objectContaining({ tanggalBeli: '2026-04-01', qtyDasar: '8.00', nilai: '44000.00' })
	]);

	const maret = await stok({ unitId: 'u-dinas-a', barangId: 'b-pulpen', tanggal: '2026-03-15' });
	expect(maret.data[0].qty).toBe('10.00');
});

test('barang tanpa sisa tidak muncul', async () => {
	await catat('PEMBELIAN', '2026-03-01', '5.00', '1000.00');
	await catat('PENYALURAN', '2026-03-02', '5.00');
	expect((await stok({ unitId: 'u-dinas-a' })).data).toEqual([]);
});

test('unit di luar cakupan ditolak', async () => {
	await expect(stok({ unitId: 'u-dinas-b' })).rejects.toMatchObject({ status: 403 });
});

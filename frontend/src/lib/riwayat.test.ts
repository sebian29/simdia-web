import { describe, expect, test } from 'vitest';
import { pisahRiwayat } from './riwayat.ts';

type P = Parameters<typeof pisahRiwayat>[0][number];
const p = (id: string, jenis: P['jenis'], status: P['status'] = 'SELESAI') => ({ id, jenis, status });
const id = (daftar: { id: string }[]) => daftar.map((x) => x.id);

describe('riwayat proses ekspor/impor', () => {
	// Daftar dari server: yang terbaru di depan.
	test('hanya proses terbaru tiap jenis yang tampil, sisanya masuk riwayat', () => {
		const hasil = pisahRiwayat([
			p('3', 'EKSPOR_BARANG'),
			p('2', 'IMPOR_BARANG'),
			p('1', 'EKSPOR_BARANG'),
			p('0', 'EKSPOR_BARANG', 'DIBATALKAN')
		]);

		expect(id(hasil.utama)).toEqual(['3', '2']);
		expect(id(hasil.riwayat)).toEqual(['1', '0']);
	});

	test('proses yang masih berjalan tidak disembunyikan', () => {
		const hasil = pisahRiwayat([
			p('2', 'EKSPOR_BARANG', 'BERJALAN'),
			p('1', 'EKSPOR_BARANG', 'BERJALAN')
		]);

		expect(id(hasil.utama)).toEqual(['2', '1']);
		expect(hasil.riwayat).toEqual([]);
	});
});

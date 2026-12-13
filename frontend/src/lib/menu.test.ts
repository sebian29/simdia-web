import { expect, test } from 'vitest';
import { menuUntuk } from './menu';

test('menu hanya berisi yang diizinkan', () => {
	expect(menuUntuk(['transaksi:baca']).map((m) => m.href)).toEqual(['/transaksi']);
	expect(menuUntuk([])).toEqual([]);
});

test('tiap hak membuka menunya, dalam urutan menu', () => {
	const pasangan = [
		['/transaksi', 'transaksi:baca'],
		['/opname', 'opname:baca'],
		['/laporan', 'laporan:baca'],
		['/barang', 'barang:baca'],
		['/kodefikasi', 'kodefikasi:baca'],
		['/unit', 'unit:baca'],
		['/pengguna', 'pengguna:baca'],
		['/peran', 'peran:kelola'],
		['/audit', 'audit:baca'],
		['/periode', 'periode:kelola']
	];
	const semuaHakTerbalik = pasangan.map(([, hak]) => hak).reverse();

	expect(menuUntuk(semuaHakTerbalik).map((m) => [m.href, m.hak])).toEqual(pasangan);
});

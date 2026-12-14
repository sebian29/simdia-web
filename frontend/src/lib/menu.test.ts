import { expect, test } from 'vitest';
import { hakHalaman, menuUntuk } from './menu';

test('menu hanya berisi yang diizinkan', () => {
	expect(menuUntuk(['transaksi:baca']).map((m) => m.href)).toEqual(['/transaksi']);
	expect(menuUntuk([])).toEqual([]);
});

test('tiap hak membuka menunya, dalam urutan menu', () => {
	const pasangan = [
		['/transaksi', 'transaksi:baca'],
		['/opname', 'opname:baca'],
		['/laporan', 'laporan:baca'],
		['/tutup-buku', 'tutupbuku:baca'],
		['/barang', 'barang:baca'],
		['/kodefikasi', 'kodefikasi:baca'],
		['/satuan', 'barang:baca'],
		['/unit', 'unit:baca'],
		['/data', 'barang:baca'],
		['/pengguna', 'pengguna:baca'],
		['/peran', 'peran:kelola'],
		['/audit', 'audit:baca'],
		['/periode', 'periode:kelola'],
		['/pengaturan', 'pengaturan:kelola']
	];
	const semuaHakTerbalik = [...new Set(pasangan.map(([, hak]) => hak))].reverse();

	expect(menuUntuk(semuaHakTerbalik).map((m) => [m.href, m.hak])).toEqual(pasangan);
});

test('hak halaman berlaku untuk halaman menu dan turunannya', () => {
	expect(hakHalaman('/pengguna')).toBe('pengguna:baca');
	expect(hakHalaman('/pengguna/')).toBe('pengguna:baca');
	expect(hakHalaman('/audit/1')).toBe('audit:baca');
	expect(hakHalaman('/')).toBeUndefined();
	expect(hakHalaman('/penggunaan')).toBeUndefined();
});

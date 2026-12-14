import { describe, expect, it } from 'vitest';
import { pilihan, denganInduk, potong, saringBaris, type Kolom } from './tabel.ts';

type B = { nama: string; jenis: string; tgl: string; catatan: string };
const data: B[] = [
	{ nama: 'Pulpen', jenis: 'Masuk', tgl: '2026-01-05', catatan: 'biru' },
	{ nama: 'Kertas', jenis: 'Keluar', tgl: '2026-02-10', catatan: '' },
	{ nama: 'Map', jenis: 'Masuk', tgl: '2026-03-01', catatan: '' }
];
const kolom: Kolom<B>[] = [
	{ judul: 'Nama', isi: (b) => b.nama },
	{ judul: 'Jenis', isi: (b) => b.jenis, saring: 'pilihan' },
	{ judul: 'Tanggal', isi: (b) => b.tgl, saring: 'tanggal' }
];
const nama = (s: Parameters<typeof saringBaris<B>>[2], tambahan?: (b: B) => string) =>
	saringBaris(data, kolom, s, tambahan).map((b) => b.nama);
const kosong = { cari: '', pilihan: {}, dari: '', sampai: '' };

describe('saringBaris', () => {
	it('mencari di semua kolom tanpa membedakan huruf besar', () => {
		expect(nama({ ...kosong, cari: ' KELU ' })).toEqual(['Kertas']);
	});

	it('mencari juga di teks tambahan', () => {
		expect(nama({ ...kosong, cari: 'biru' })).toEqual([]);
		expect(nama({ ...kosong, cari: 'biru' }, (b) => b.catatan)).toEqual(['Pulpen']);
	});

	it('menggabungkan pilihan kolom dan rentang tanggal', () => {
		expect(nama({ ...kosong, pilihan: { Jenis: 'Masuk' } })).toEqual(['Pulpen', 'Map']);
		expect(nama({ ...kosong, pilihan: { Jenis: 'Masuk' }, dari: '2026-02-01' })).toEqual(['Map']);
		expect(nama({ ...kosong, sampai: '2026-02-10' })).toEqual(['Pulpen', 'Kertas']);
	});
});

it('pilihan berisi nilai unik terurut', () => {
	expect(pilihan(data, kolom[1])).toEqual(['Keluar', 'Masuk']);
});

describe('potong', () => {
	const angka = Array.from({ length: 26 }, (_, n) => n + 1);

	it('memotong per halaman', () => {
		const p = potong(angka, 2, 20);
		expect([p.baris, p.halaman, p.jumlahHalaman]).toEqual([[21, 22, 23, 24, 25, 26], 2, 2]);
	});

	it('menjepit halaman di luar jangkauan', () => {
		expect(potong(angka, 9, 10).halaman).toBe(3);
		expect(potong([], 3, 10)).toEqual({ baris: [], halaman: 1, jumlahHalaman: 1 });
	});
});

it('denganInduk menyertakan semua induk dari baris yang cocok, tanpa mengulang', () => {
	const semua = ['urusan', 'bidang A', 'opd 1', 'opd 2', 'bidang B', 'opd 3'];
	const tingkat = [0, 1, 2, 2, 1, 2];

	expect(denganInduk(semua, ['opd 1', 'opd 2'], tingkat)).toEqual([
		'urusan',
		'bidang A',
		'opd 1',
		'opd 2'
	]);
	expect(denganInduk(semua, ['opd 3'], tingkat)).toEqual(['urusan', 'bidang B', 'opd 3']);
	expect(denganInduk(semua, [], tingkat)).toEqual([]);
});

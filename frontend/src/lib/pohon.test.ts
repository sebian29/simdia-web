import { expect, test } from 'vitest';
import { cabangAktif, susunPohon, turunan } from './pohon.ts';

const d = [
	{ id: 'a', parentId: null },
	{ id: 'b', parentId: 'a' },
	{ id: 'c', parentId: 'b' }
];

test('daftar datar menjadi pohon', () => {
	expect(susunPohon(d)[0].anak[0].anak[0].id).toBe('c');
});

test('turunan memuat simpul itu sendiri dan semua di bawahnya', () => {
	expect([...turunan(d, 'b')].sort()).toEqual(['b', 'c']);
});

test('urutan daftar dipertahankan, anak boleh mendahului induk', () => {
	const acak = [
		{ id: 'z', parentId: 'a' },
		{ id: 'a', parentId: null },
		{ id: 'y', parentId: 'a' }
	];
	expect(susunPohon(acak)[0].anak.map((s) => s.id)).toEqual(['z', 'y']);
});

test('simpul yang induknya di luar daftar menjadi akar', () => {
	// Pengguna bercakupan satu SKPD tidak menerima unit di atasnya.
	expect(susunPohon(d.slice(1)).map((s) => s.id)).toEqual(['b']);
});

test('cabang aktif membuang simpul nonaktif beserta turunannya', () => {
	const unit = [
		{ id: 'cucu', parentId: 'anak', aktif: true },
		{ id: 'anak', parentId: 'akar', aktif: false },
		{ id: 'akar', parentId: null, aktif: true },
		{ id: 'lain', parentId: 'akar', aktif: true },
		// Induknya di luar daftar: hanya statusnya sendiri yang bisa dinilai.
		{ id: 'lepas', parentId: 'tidak-ada', aktif: true }
	];

	expect(cabangAktif(unit).map((u) => u.id)).toEqual(['akar', 'lain', 'lepas']);
});

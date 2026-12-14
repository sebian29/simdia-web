import { expect, test } from 'vitest';
import { cabangAktif, turunan } from './pohon.ts';

const d = [
	{ id: 'a', parentId: null },
	{ id: 'b', parentId: 'a' },
	{ id: 'c', parentId: 'b' }
];

test('turunan memuat simpul itu sendiri dan semua di bawahnya', () => {
	expect([...turunan(d, 'b')].sort()).toEqual(['b', 'c']);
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

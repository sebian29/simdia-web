import { expect, test } from 'vitest';
import { susunPohon, turunan } from './pohon.ts';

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

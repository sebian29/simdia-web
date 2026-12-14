import { describe, expect, it } from 'vitest';
import { komposisi } from './komposisi.ts';

const s = (barangId: string, nilai: string) => ({ barangId, barangNama: barangId.toUpperCase(), nilai });

describe('komposisi', () => {
	it('menggabungkan unit, mengurutkan, dan menyisakan Lainnya', () => {
		const hasil = komposisi([s('a', '10.00'), s('b', '50.00'), s('a', '20.00'), s('c', '20.00')], 2);
		expect(hasil).toEqual([
			{ nama: 'B', sen: 5000, persen: 50 },
			{ nama: 'A', sen: 3000, persen: 30 },
			{ nama: 'Lainnya', sen: 2000, persen: 20 }
		]);
	});

	it('kosong bila tidak ada nilai', () => {
		expect(komposisi([s('a', '0.00')], 2)).toEqual([]);
	});
});

import { describe, expect, test } from 'vitest';
import {
	angkaAmbigu,
	bagiBiaya,
	dariSen,
	kaliBagi,
	keDesimal,
	keSen,
	rupiah,
	tulisJumlah,
	uraiSatuan
} from './angka.ts';

describe('keSen dan dariSen', () => {
	test('string desimal menjadi bilangan bulat seperseratus dan kembali', () => {
		expect(keSen('8333.33')).toBe(833333);
		expect(keSen('12')).toBe(1200);
		expect(keSen('0.5')).toBe(50);
		expect(keSen('-0.01')).toBe(-1);
		expect(dariSen(833333)).toBe('8333.33');
		expect(dariSen(1200)).toBe('12.00');
		expect(dariSen(5)).toBe('0.05');
		expect(dariSen(-1)).toBe('-0.01');
	});

	test('nol negatif tetap "0.00"', () => {
		expect(dariSen(-0)).toBe('0.00');
		expect(Object.is(keSen('-0.00'), 0)).toBe(true);
	});

	test('bentuk yang salah atau di luar bilangan bulat aman ditolak', () => {
		for (const s of ['', ' 1', '1,5', '1.234', 'abc', '.5', '1e3']) {
			expect(() => keSen(s), s).toThrow(RangeError);
		}
		expect(() => keSen('99999999999999999.00')).toThrow(RangeError);
		expect(() => dariSen(1.5)).toThrow(RangeError);
		expect(() => dariSen(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
	});
});

describe('kaliBagi', () => {
	test('HALF_UP, menjauhi nol, tanpa kehilangan ketelitian pada perkalian besar', () => {
		expect(kaliBagi(5, 1, 2)).toBe(3);
		expect(kaliBagi(-5, 1, 2)).toBe(-3);
		expect(kaliBagi(10000, 1, 3)).toBe(3333);
		// Hasil antara 9e18 melewati Number.MAX_SAFE_INTEGER.
		expect(kaliBagi(9_000_000_000_001, 1_000_000, 1_000_000)).toBe(9_000_000_000_001);
		expect(() => kaliBagi(9_000_000_000_000_000, 2, 1)).toThrow(RangeError);
	});
});

describe('bagiBiaya', () => {
	test('bagian dipotong ke arah nol tanpa -0', () => {
		expect(bagiBiaya([10000, 10000], -1)).toEqual([0, -1]);
		expect(bagiBiaya([0, 0, 0], -2)).toEqual([0, 0, -2]);
		expect(bagiBiaya([], 0)).toEqual([]);
	});
});

describe('tampilan', () => {
	test('rupiah berformat Indonesia', () => {
		expect(rupiah('100000.00')).toBe('Rp100.000,00');
		expect(rupiah('8333.33')).toBe('Rp8.333,33');
		expect(rupiah('0')).toBe('Rp0,00');
		expect(rupiah('1234567.5')).toBe('Rp1.234.567,50');
		expect(rupiah('-1000.00')).toBe('-Rp1.000,00');
	});

	test('jumlah tanpa nol ekor', () => {
		expect(tulisJumlah('12.00')).toBe('12');
		expect(tulisJumlah('1000.50')).toBe('1.000,5');
		expect(tulisJumlah('0.25')).toBe('0,25');
	});

	test('jumlah diurai ke satuan terbesar lebih dulu', () => {
		expect(uraiSatuan('15.00', [{ satuan: 'box', faktor: '12' }], 'pcs')).toBe('1 box 3 pcs');
		expect(uraiSatuan('12.00', [{ satuan: 'box', faktor: '12.00' }], 'pcs')).toBe('1 box');
		expect(uraiSatuan('0.00', [{ satuan: 'box', faktor: '12' }], 'pcs')).toBe('0 pcs');
		expect(uraiSatuan('2.50', [], 'liter')).toBe('2,5 liter');
		const dua = [
			{ satuan: 'box', faktor: '12' },
			{ satuan: 'karton', faktor: '144' }
		];
		expect(uraiSatuan('301.00', dua, 'pcs')).toBe('2 karton 1 box 1 pcs');
		// Satuan yang lebih kecil daripada satuan dasar tidak dipakai untuk mengurai.
		expect(uraiSatuan('3.00', [{ satuan: 'lembar', faktor: '0.50' }], 'rim')).toBe('3 rim');
	});

	test('isian pengguna: titik ribuan dan koma desimal, atau titik desimal', () => {
		expect(keDesimal('90000')).toBe('90000.00');
		expect(keDesimal(' 90.000 ')).toBe('90000.00');
		expect(keDesimal('90.000,5')).toBe('90000.50');
		expect(keDesimal('1.500')).toBe('1500.00');
		expect(keDesimal('1.50')).toBe('1.50');
		expect(keDesimal('2,5')).toBe('2.50');
		expect(keDesimal('-1.000')).toBe('-1000.00');
		for (const s of ['', 'a', '1,234', '1.0000', '1.000.00', '1,5,0', '99999999999999999']) {
			expect(keDesimal(s), s).toBeNull();
		}
	});

	test('"0." diikuti tiga angka tidak dibaca sebagai ribuan', () => {
		for (const s of ['0.500', ' 0.250 ', '-0.500', '0.500,5', '0.500.000', '00.500', '012.000']) {
			expect(keDesimal(s), s).toBeNull();
		}
		for (const s of ['0.500', '-0.250', '00.500']) expect(angkaAmbigu(s), s).toMatch(/ambigu/i);
		for (const s of ['0.5', '0,50', '500', '1.500', '10.500', 'abc', '']) {
			expect(angkaAmbigu(s), s).toBeNull();
		}
		expect(keDesimal('0.5')).toBe('0.50');
		expect(keDesimal('10.500')).toBe('10500.00');
	});
});

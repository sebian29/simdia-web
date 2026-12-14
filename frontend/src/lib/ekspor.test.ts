import { expect, test } from 'vitest';
import { formatExcel, namaBerkas, teksPdf } from './ekspor.ts';

test('uang selalu dua desimal, jumlah mengikuti isinya', () => {
	expect(teksPdf(120000, true)).toBe('120.000,00');
	expect(teksPdf(12000, false)).toBe('12.000');
	expect(teksPdf(1.5, false)).toBe('1,5');
	expect(teksPdf('≈ Rp 5,00', false)).toBe('~ Rp 5,00');
});

test('format Excel tidak menyisakan koma menggantung', () => {
	expect(formatExcel(120000, true)).toBe('#,##0.00');
	expect(formatExcel(10, false)).toBe('#,##0');
	expect(formatExcel(1.5, false)).toBe('#,##0.00');
});

test('nama berkas dari judul', () => {
	expect(namaBerkas('Daftar barang!', 'pdf')).toBe('daftar-barang.pdf');
});

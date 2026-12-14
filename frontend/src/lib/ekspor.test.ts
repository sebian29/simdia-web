import { expect, test } from 'vitest';
import { formatExcel, namaBerkas, selExcel, teksPdf } from './ekspor.ts';

test('uang selalu dua desimal, jumlah mengikuti isinya', () => {
	expect(teksPdf(120000, true)).toBe('120.000,00');
	expect(teksPdf(12000, false)).toBe('12.000');
	expect(teksPdf(1.5, false)).toBe('1,5');
	expect(teksPdf('≈ Rp 5,00', false)).toBe('~ Rp 5,00');
});

test('tanggal di PDF ditulis dd/mm/yyyy, teks lain dibiarkan', () => {
	expect(teksPdf('2026-03-05', false)).toBe('05/03/2026');
	expect(teksPdf('SPPB-2026-03-05', false)).toBe('SPPB-2026-03-05');
	expect(teksPdf('', false)).toBe('');
});

test('format Excel tidak menyisakan koma menggantung', () => {
	expect(formatExcel(120000, true)).toBe('#,##0.00');
	expect(formatExcel(10, false)).toBe('#,##0');
	expect(formatExcel(1.5, false)).toBe('#,##0.00');
});

test('nama berkas dari judul', () => {
	expect(namaBerkas('Daftar barang!', 'pdf')).toBe('daftar-barang.pdf');
});

test('tanggal di Excel menjadi sel tanggal berformat dd/mm/yyyy', () => {
	expect(selExcel('2026-03-05', false)).toEqual({
		type: Date,
		value: new Date('2026-03-05T00:00:00Z'),
		format: 'dd/mm/yyyy'
	});
	expect(selExcel('Kertas', false)).toEqual({ value: 'Kertas' });
	expect(selExcel(10, false)).toEqual({ value: 10, format: '#,##0' });
});

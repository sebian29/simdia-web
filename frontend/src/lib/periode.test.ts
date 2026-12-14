import { expect, test } from 'vitest';
import { tulisSel } from './laporan.ts';
import { semesterBerakhirTerakhir, tanggalAngka } from './periode.ts';

test('semester terakhir yang sudah berakhir', () => {
	expect(semesterBerakhirTerakhir('2026-06-30')).toEqual({ tahun: 2025, semester: 2 });
	expect(semesterBerakhirTerakhir('2026-07-01')).toEqual({ tahun: 2026, semester: 1 });
	expect(semesterBerakhirTerakhir('2026-12-31')).toEqual({ tahun: 2026, semester: 1 });
	expect(semesterBerakhirTerakhir('2027-01-01')).toEqual({ tahun: 2026, semester: 2 });
});

test('tanggal ditulis dd/mm/yyyy, di fungsi dan di sel laporan pada layar', () => {
	expect(tanggalAngka('2026-03-05')).toBe('05/03/2026');
	expect(tanggalAngka('SPPB-2026-03-05')).toBe('SPPB-2026-03-05');
	expect(tulisSel('teks', '2026-03-05')).toBe('05/03/2026');
});

import { expect, test } from 'vitest';
import { semesterBerakhirTerakhir } from './periode.ts';

test('semester terakhir yang sudah berakhir', () => {
	expect(semesterBerakhirTerakhir('2026-06-30')).toEqual({ tahun: 2025, semester: 2 });
	expect(semesterBerakhirTerakhir('2026-07-01')).toEqual({ tahun: 2026, semester: 1 });
	expect(semesterBerakhirTerakhir('2026-12-31')).toEqual({ tahun: 2026, semester: 1 });
	expect(semesterBerakhirTerakhir('2027-01-01')).toEqual({ tahun: 2026, semester: 2 });
});

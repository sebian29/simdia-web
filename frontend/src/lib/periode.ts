/** Semester dan tanggal, dipakai bersama oleh layar dan data tiruan. Tanggal selalu YYYY-MM-DD. */
import type { components } from './api/schema.d.ts';

export type Semester = components['schemas']['Semester'];

export const NAMA_SEMESTER: Record<Semester, string> = { 1: 'Semester I', 2: 'Semester II' };

export const NAMA_STATUS_OPNAME = { DRAF: 'Draf', SAH: 'Disahkan', BATAL: 'Dibatalkan' };

export function rentangSemester(tahun: number, semester: Semester) {
	return semester === 1
		? { dari: `${tahun}-01-01`, sampai: `${tahun}-06-30` }
		: { dari: `${tahun}-07-01`, sampai: `${tahun}-12-31` };
}

export const semesterDari = (tanggal: string) => ({
	tahun: Number(tanggal.slice(0, 4)),
	semester: (Number(tanggal.slice(5, 7)) <= 6 ? 1 : 2) as Semester
});

export function tanggalSah(tanggal: string) {
	const waktu = new Date(`${tanggal}T00:00:00Z`);
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(tanggal) &&
		!Number.isNaN(waktu.getTime()) &&
		waktu.toISOString().startsWith(tanggal)
	);
}

/** "2026-01-01" menjadi "1 Januari 2026". */
export const tanggalPanjang = (tanggal: string) =>
	new Date(`${tanggal}T00:00:00Z`).toLocaleDateString('id-ID', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});

/** Semester terakhir yang seluruh harinya sudah lewat; hanya itu yang bisa ditutup. */
export function semesterBerakhirTerakhir(hariIni: string): { tahun: number; semester: Semester } {
	const { tahun, semester } = semesterDari(hariIni);
	return semester === 2 ? { tahun, semester: 1 } : { tahun: tahun - 1, semester: 2 };
}

/** "2026-03-05" menjadi "05/03/2026" untuk laporan; teks lain dibiarkan. */
export const tanggalAngka = (teks: string) =>
	teks.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');

/** YYYY-MM-DD menjadi "14 Des 2026" untuk tampilan tabel. */
export const tanggalPendek = (iso: string) =>
	new Date(`${iso}T00:00:00Z`).toLocaleDateString('id-ID', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});

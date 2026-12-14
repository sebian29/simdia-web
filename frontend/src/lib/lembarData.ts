/** Susunan kolom lembar ekspor/impor, dipakai bersama oleh layar dan data tiruan. */
import type { components } from './api/schema.d.ts';

export type JenisPekerjaan = components['schemas']['JenisPekerjaan'];

export const NAMA_PEKERJAAN: Record<JenisPekerjaan, string> = {
	EKSPOR_BARANG: 'Ekspor barang persediaan',
	IMPOR_BARANG: 'Impor barang persediaan',
	EKSPOR_UNIT: 'Ekspor unit kerja',
	IMPOR_UNIT: 'Impor unit kerja'
};

export const KOLOM_BARANG = ['Kode Barang', 'NUSP', 'Nama Barang', 'Satuan Dasar', 'Konversi'];

export const KOLOM_UNIT = [
	'Urusan',
	'Bidang',
	'OPD',
	'Sub',
	'Nama Unit',
	'Nama Pejabat',
	'Jabatan Pejabat',
	'NIP Pejabat',
	'Nama Pengurus',
	'Jabatan Pengurus',
	'NIP Pengurus'
];

/** Angka sebesar ini sudah kehilangan digit akhir di Excel, misalnya NIP yang tidak diketik sebagai teks. */
export const ANGKA_TERPOTONG = '#ANGKA_TERPOTONG';

export const BATAS_BARIS = 20_000;

/** Isi satu sel sebagai teks. */
export function teksSel(sel: unknown): string {
	if (sel === null || sel === undefined) return '';
	if (typeof sel === 'number' && !Number.isSafeInteger(sel) && Number.isInteger(sel)) {
		return ANGKA_TERPOTONG;
	}
	return String(sel).trim();
}

/** Lembar pertama berkas `.xlsx` sebagai teks. Pustakanya baru diunduh saat dipakai. */
export async function bacaXlsx(berkas: File): Promise<string[][]> {
	const { readSheet } = await import('read-excel-file/browser');
	const lembar = await readSheet(berkas);
	return lembar.map((baris) => baris.map(teksSel));
}

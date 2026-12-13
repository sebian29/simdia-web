import { http } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { db } from '../db.ts';
import { halamanDari, periksaHak } from './akses.ts';

type Catatan = Record<string, unknown> | null;

/** Tanpa saringan status: orang yang menonaktifkan dirinya tetap tercatat sebagai pelaku. */
const emailSesi = () =>
	db.data.pengguna.find((p) => p.id === db.data.sesiPenggunaId)?.email ?? '-';

/**
 * Menambah satu baris audit; pemanggil yang menyimpan dengan `db.simpan()`.
 * `sebelum` dan `sesudah` tidak boleh memuat password atau token.
 */
export function catat(
	aksi: string,
	objek: string,
	objekId: string | null,
	sebelum: Catatan = null,
	sesudah: Catatan = null,
	pelaku = emailSesi()
) {
	db.data.audit.push({
		id: crypto.randomUUID(),
		waktu: new Date().toISOString(),
		pelaku,
		aksi,
		objek,
		objekId,
		sebelum,
		sesudah,
		ip: '127.0.0.1'
	});
}

/** Tanggal setempat, supaya saringan cocok dengan waktu yang tampil di layar. */
function tanggal(waktu: string) {
	const t = new Date(waktu);
	const dua = (n: number) => String(n).padStart(2, '0');
	return `${t.getFullYear()}-${dua(t.getMonth() + 1)}-${dua(t.getDate())}`;
}

export const audit = [
	http.get('*/api/audit', ({ request }) => {
		const akun = periksaHak('audit:baca');
		if (akun instanceof Response) return akun;

		const query = new URL(request.url).searchParams;
		const [dari, sampai, aksi] = ['dari', 'sampai', 'aksi'].map((k) => query.get(k));
		const pelaku = query.get('pelaku')?.toLowerCase();
		const baris: components['schemas']['Audit'][] = db.data.audit
			.filter(
				(a) =>
					(!dari || tanggal(a.waktu) >= dari) &&
					(!sampai || tanggal(a.waktu) <= sampai) &&
					(!aksi || a.aksi === aksi) &&
					(!pelaku || a.pelaku.toLowerCase().includes(pelaku))
			)
			.reverse();
		return halamanDari(request, baris, (a) => [a.pelaku, a.aksi, a.objek]);
	})
];

/** Daftar proses ekspor/impor: hanya yang terbaru tiap jenis yang dipajang, sisanya jadi riwayat. */
import type { components } from './api/schema.d.ts';

type Proses = Pick<components['schemas']['Pekerjaan'], 'id' | 'jenis' | 'status'>;

/** `daftar` berurutan dari yang terbaru. Proses yang masih berjalan selalu dipajang. */
export function pisahRiwayat<T extends Proses>(daftar: T[]) {
	const sudah = new Set<T['jenis']>();
	const utama: T[] = [];
	const riwayat: T[] = [];
	for (const p of daftar) {
		(p.status === 'BERJALAN' || !sudah.has(p.jenis) ? utama : riwayat).push(p);
		sudah.add(p.jenis);
	}
	return { utama, riwayat };
}

import { GalatApi } from './api/client.ts';

export const UKURAN_HALAMAN = 20;

/** Seluruh baris satu daftar, untuk pilihan formulir; 100 adalah ukuran halaman terbesar. */
export async function semuaBaris<T>(
	ambilHalaman: (query: { halaman: number; ukuran: number }) => Promise<{ data: T[]; total: number }>
): Promise<T[]> {
	const semua: T[] = [];
	for (let halaman = 1; ; halaman++) {
		const { data, total } = await ambilHalaman({ halaman, ukuran: 100 });
		semua.push(...data);
		if (!data.length || semua.length >= total) return semua;
	}
}

/** Keadaan satu daftar berhalaman untuk `Tabel`. `data` bernilai null sebelum berhasil dimuat. */
export class Daftar<T> {
	data = $state.raw<T[] | null>(null);
	total = $state(0);
	halaman = $state(1);
	galat = $state('');
	memuat = $state(false);
	#urutan = 0;
	#ambil: (halaman: number) => Promise<{ data: T[]; total: number }>;

	constructor(ambil: (halaman: number) => Promise<{ data: T[]; total: number }>) {
		this.#ambil = ambil;
	}

	/** Memuat satu halaman; tanpa argumen memuat ulang halaman yang sedang tampil. */
	async muat(halaman = this.halaman): Promise<void> {
		const urutan = ++this.#urutan;
		this.memuat = true;
		this.galat = '';
		try {
			const hasil = await this.#ambil(halaman);
			if (urutan !== this.#urutan) return;
			const terakhir = Math.max(1, Math.ceil(hasil.total / UKURAN_HALAMAN));
			if (!hasil.data.length && halaman > terakhir) return await this.muat(terakhir);
			this.data = hasil.data;
			this.total = hasil.total;
			this.halaman = halaman;
		} catch (galat) {
			if (!(galat instanceof GalatApi)) throw galat;
			if (urutan === this.#urutan) this.galat = galat.message;
		} finally {
			if (urutan === this.#urutan) this.memuat = false;
		}
	}
}

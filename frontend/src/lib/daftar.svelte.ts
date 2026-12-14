import { GalatApi } from './api/client.ts';

/** Ukuran halaman awal semua tabel. */
export const UKURAN_HALAMAN = 20;

/** Halaman yang diminta bersamaan setelah jumlah totalnya diketahui. */
const SERENTAK = 8;

/** Seluruh baris satu daftar berhalaman; 100 adalah ukuran halaman terbesar. */
export async function semuaBaris<T>(
	ambilHalaman: (query: { halaman: number; ukuran: number }) => Promise<{ data: T[]; total: number }>
): Promise<T[]> {
	const ukuran = 100;
	const pertama = await ambilHalaman({ halaman: 1, ukuran });
	const semua = [...pertama.data];
	const jumlahHalaman = Math.ceil(pertama.total / ukuran);
	for (let mulai = 2; mulai <= jumlahHalaman; mulai += SERENTAK) {
		const banyak = Math.min(SERENTAK, jumlahHalaman - mulai + 1);
		const hasil = await Promise.all(
			Array.from({ length: banyak }, (_, i) => ambilHalaman({ halaman: mulai + i, ukuran }))
		);
		for (const { data } of hasil) semua.push(...data);
	}
	return semua;
}

/** Isi satu tabel. `data` bernilai null sebelum berhasil dimuat. */
export class Daftar<T> {
	data = $state.raw<T[] | null>(null);
	galat = $state('');
	memuat = $state(false);
	#urutan = 0;
	#ambil: () => Promise<T[]>;

	constructor(ambil: () => Promise<T[]>) {
		this.#ambil = ambil;
	}

	async muat(): Promise<void> {
		const urutan = ++this.#urutan;
		this.memuat = true;
		this.galat = '';
		try {
			const hasil = await this.#ambil();
			if (urutan === this.#urutan) this.data = hasil;
		} catch (galat) {
			if (!(galat instanceof GalatApi)) throw galat;
			if (urutan === this.#urutan) this.galat = galat.message;
		} finally {
			if (urutan === this.#urutan) this.memuat = false;
		}
	}
}

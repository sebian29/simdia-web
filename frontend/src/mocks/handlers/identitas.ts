import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db } from '../db.ts';
import { periksaHak } from './akses.ts';
import { catat } from './audit.ts';
import { badan, tidakSah } from './galat.ts';

type Identitas = components['schemas']['Identitas'];

const BATAS_TEKS = {
	namaAplikasi: 40,
	keterangan: 400,
	provinsi: 80,
	kabupatenKota: 80,
	tempat: 80
} as const;
const BATAS_GAMBAR = { logoSitus: 400_000, logoLaporan: 400_000, latarMasuk: 1_500_000 } as const;

/** SVG ditolak: bisa memuat skrip dan tidak bisa ditanam ke PDF. */
const GAMBAR = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

export const identitas = [
	http.get('*/api/identitas', () => HttpResponse.json(db.data.identitas)),

	http.put('*/api/identitas', async ({ request }) => {
		const akun = periksaHak('pengaturan:kelola');
		if (akun instanceof Response) return akun;
		const isi = ((await badan<Identitas | null>(request)) ?? {}) as Partial<Identitas>;

		const baru = { ...db.data.identitas };
		const periksa: Record<string, string | null> = {};
		for (const [k, batas] of Object.entries(BATAS_TEKS) as [keyof typeof BATAS_TEKS, number][]) {
			const teks = typeof isi[k] === 'string' ? isi[k].trim() : '';
			baru[k] = teks;
			periksa[k] = teks.length > batas ? `Paling banyak ${batas} huruf` : null;
		}
		periksa.namaAplikasi ??= cekWajib(baru.namaAplikasi);
		for (const [k, batas] of Object.entries(BATAS_GAMBAR) as [keyof typeof BATAS_GAMBAR, number][]) {
			const gambar = isi[k] ?? null;
			baru[k] = gambar;
			periksa[k] =
				gambar === null
					? null
					: !GAMBAR.test(gambar)
						? 'Harus gambar PNG, JPEG, atau WebP'
						: gambar.length > batas
							? 'Gambar terlalu besar'
							: null;
		}
		const salah = tidakSah(periksa);
		if (salah) return salah;

		// Isi gambar tidak masuk audit: besar dan tidak terbaca.
		const ringkas = (i: Identitas) => ({
			...i,
			logoSitus: !!i.logoSitus,
			logoLaporan: !!i.logoLaporan,
			latarMasuk: !!i.latarMasuk
		});
		const sebelum = ringkas(db.data.identitas);
		db.data.identitas = baru;
		catat('IDENTITAS_DIUBAH', 'identitas', null, sebelum, ringkas(baru));
		db.simpan();
		return HttpResponse.json(baru);
	})
];

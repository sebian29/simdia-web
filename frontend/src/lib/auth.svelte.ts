import { ke } from '#lib/alamat.ts';
import { ambil, api, GalatApi } from './api/client.ts';
import type { components } from './api/schema.d.ts';

type Saya = components['schemas']['Saya'];

class Sesi {
	saya = $state<Saya | null>(null);

	/** Membaca sesi dari server. Melempar GalatApi bila jawabannya tidak bisa dipastikan. */
	async muat(): Promise<void> {
		try {
			this.saya = await ambil(api.GET('/api/auth/saya'));
		} catch (galat) {
			if (!(galat instanceof GalatApi && galat.status === 401)) throw galat;
			this.saya = null;
		}
	}

	punya(hak: string): boolean {
		return this.saya?.hak.some((h) => h === hak) ?? false;
	}
}

export const sesi = new Sesi();

// Sesi yang habis atau dikunci di tengah pemakaian: penjaga rute bereaksi terhadap sesi.saya.
api.use({
	async onResponse({ response, schemaPath }) {
		if (response.status === 401 && schemaPath !== '/api/auth/login') sesi.saya = null;
		if (response.status === 403) {
			// Salinan, supaya badan aslinya tetap bisa dibaca pemanggil.
			const problem = await response
				.clone()
				.json()
				.catch(() => null);
			// Kegagalan memuat ulang tidak boleh menggantikan galat permintaan aslinya.
			if (problem?.kode === 'WAJIB_GANTI_PASSWORD') await sesi.muat().catch(() => {});
		}
	}
});

/** Panggil sebelum POST, supaya cookie XSRF-TOKEN ada. */
export async function siapkanCsrf(): Promise<void> {
	await ambil(api.GET('/api/auth/csrf'));
}

/** Keluar lalu memuat ulang halaman masuk. Melempar GalatApi bila sesi mungkin masih hidup. */
export async function keluar(): Promise<void> {
	try {
		await siapkanCsrf();
		await ambil(api.POST('/api/auth/logout'));
	} catch (galat) {
		if (!(galat instanceof GalatApi && galat.status === 401)) throw galat;
	}
	// Muat ulang penuh supaya tidak ada data akun sebelumnya yang tersisa di memori.
	location.assign(ke('/masuk'));
}

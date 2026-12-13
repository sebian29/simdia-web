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

// Sesi yang habis di tengah pemakaian: penjaga rute bereaksi terhadap saya = null.
api.use({
	onResponse({ response, schemaPath }) {
		if (response.status === 401 && schemaPath !== '/api/auth/login') sesi.saya = null;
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
	location.assign('/masuk');
}

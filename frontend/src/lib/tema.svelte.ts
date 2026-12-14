import { ambil, api, GalatApi } from './api/client.ts';
import { sesi, siapkanCsrf } from './auth.svelte.ts';
import type { components } from './api/schema.d.ts';

export type Preferensi = components['schemas']['Preferensi'];
export type Tema = 'terang' | 'gelap';

/** Kunci yang sama dibaca skrip di app.html sebelum halaman digambar. */
const KUNCI = 'simdia-tema';
const AWAL: Preferensi = { tema: 'sistem', aksen: 'hijau', padat: false };

const adaDokumen = typeof document !== 'undefined';

function tersimpan(): Preferensi {
	if (!adaDokumen) return AWAL;
	try {
		return { ...AWAL, ...JSON.parse(localStorage.getItem(KUNCI) ?? '{}') };
	} catch {
		return AWAL;
	}
}

const sistemGelap = () => matchMedia('(prefers-color-scheme: dark)').matches;

let pilihan = $state<Preferensi>(tersimpan());
let gelap = $state(adaDokumen && document.documentElement.dataset.tema === 'gelap');

function pasang(baru: Preferensi) {
	pilihan = baru;
	gelap = baru.tema === 'gelap' || (baru.tema === 'sistem' && sistemGelap());
	const data = document.documentElement.dataset;
	data.tema = gelap ? 'gelap' : 'terang';
	data.aksen = baru.aksen;
	data.padat = String(baru.padat);
	localStorage.setItem(KUNCI, JSON.stringify(baru));
}

export const tema = {
	get nilai(): Tema {
		return gelap ? 'gelap' : 'terang';
	},
	get preferensi() {
		return pilihan;
	},
	/** Menerapkan preferensi akun tanpa menulis ulang ke server. */
	pakai: pasang,
	/** Menerapkan lalu menyimpan ke akun bila sedang masuk. */
	async simpan(ubahan: Partial<Preferensi>) {
		pasang({ ...pilihan, ...ubahan });
		if (!sesi.saya) return;
		await siapkanCsrf();
		const saya = await ambil(
			api.PATCH('/api/auth/saya', { body: { preferensi: { ...pilihan } } })
		);
		sesi.saya = saya;
	},
	async ganti() {
		try {
			await tema.simpan({ tema: gelap ? 'terang' : 'gelap' });
		} catch (sebab) {
			// Tampilan sudah berganti; hanya penyimpanannya yang gagal.
			if (!(sebab instanceof GalatApi)) throw sebab;
		}
	}
};

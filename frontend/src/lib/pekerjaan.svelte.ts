/** Proses ekspor/impor milik pengguna. Dipantau berkala selama masih ada yang berjalan. */
import { ambil, api, GalatApi } from './api/client.ts';
import type { components } from './api/schema.d.ts';
import { siapkanCsrf } from './auth.svelte.ts';

type Skema = components['schemas'];

const JEDA_PANTAU = 400;

class Pekerjaan {
	daftar = $state.raw<Skema['Pekerjaan'][] | null>(null);
	galat = $state('');
	/** Selesai sejak halaman proses terakhir dilihat. */
	belumDilihat = $state(0);
	#pantau: ReturnType<typeof setTimeout> | undefined;

	get berjalan() {
		return (this.daftar ?? []).filter((p) => p.status === 'BERJALAN');
	}

	async muat() {
		clearTimeout(this.#pantau);
		const tadi = new Set(this.berjalan.map((p) => p.id));
		try {
			this.daftar = await ambil(api.GET('/api/pekerjaan'));
			this.galat = '';
		} catch (sebab) {
			if (!(sebab instanceof GalatApi)) throw sebab;
			this.galat = sebab.message;
			return;
		}
		this.belumDilihat += this.daftar.filter((p) => tadi.has(p.id) && p.status !== 'BERJALAN').length;
		if (this.berjalan.length) this.#pantau = setTimeout(() => this.muat(), JEDA_PANTAU);
	}

	async mulai(body: Skema['PekerjaanInput']) {
		await siapkanCsrf();
		await ambil(api.POST('/api/pekerjaan', { body }));
		await this.muat();
	}

	async batalkan(id: string) {
		await siapkanCsrf();
		await ambil(api.POST('/api/pekerjaan/{id}/batalkan', { params: { path: { id } } }));
		await this.muat();
	}

}

export const pekerjaan = new Pekerjaan();

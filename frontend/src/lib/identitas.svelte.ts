import { ambil, api, GalatApi } from './api/client.ts';
import type { components } from './api/schema.d.ts';

type Identitas = components['schemas']['Identitas'];

class SimpananIdentitas {
	isi = $state.raw<Identitas | null>(null);
	/** Dipakai sebelum data datang, dan bila server tidak menjawab. */
	nama = $derived(this.isi?.namaAplikasi ?? 'SIMDIA');

	async muat(): Promise<void> {
		try {
			this.isi = await ambil(api.GET('/api/identitas'));
		} catch (galat) {
			// Tanpa identitas aplikasi tetap bisa dipakai dengan nama bawaan.
			if (!(galat instanceof GalatApi)) throw galat;
		}
	}
}

export const identitas = new SimpananIdentitas();

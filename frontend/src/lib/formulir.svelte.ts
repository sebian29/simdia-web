import { tick } from 'svelte';
import { GalatApi } from './api/client.ts';

/** Keadaan satu formulir: galat per isian, pesan umum, dan penanda sedang dikirim. */
export class Formulir {
	errors = $state<Record<string, string>>({});
	pesan = $state('');
	mengirim = $state(false);

	/** Pasang di `onsubmit`. `aksi` hanya dijalankan bila semua pemeriksaan lolos. */
	async kirim(
		event: SubmitEvent,
		periksa: Record<string, string | null>,
		aksi: () => Promise<void>
	): Promise<void> {
		event.preventDefault();
		if (this.mengirim) return;
		const formulir = event.currentTarget as HTMLFormElement;
		const tombol = event.submitter;

		this.pesan = '';
		this.errors = Object.fromEntries(
			Object.entries(periksa).filter((p): p is [string, string] => p[1] !== null)
		);
		if (Object.keys(this.errors).length === 0) {
			this.mengirim = true;
			try {
				await aksi();
			} catch (galat) {
				if (!(galat instanceof GalatApi)) throw galat;
				this.errors = galat.errors;
				this.pesan = galat.message;
			} finally {
				this.mengirim = false;
			}
		}

		// Tombol yang dinonaktifkan kehilangan fokus; kembalikan ke tempat yang berguna.
		await tick();
		(formulir.querySelector<HTMLElement>('[aria-invalid="true"]') ?? tombol)?.focus();
	}
}

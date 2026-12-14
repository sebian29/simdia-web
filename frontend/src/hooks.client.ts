import type { ClientInit } from '@sveltejs/kit/hooks';
import { ke } from '#lib/alamat.ts';

export const init: ClientInit = async () => {
	// Harus import.meta.env, bukan $app/env/public: konstanta lintas modul membuang
	// pemanggilnya saja, chunk berisi password contoh tetap tertulis di build/.
	if (import.meta.env.PUBLIC_MOCK === '1') {
		const { worker } = await import('./mocks/browser.ts');
		// Demo memakai data contoh besar; tes end-to-end memakai data kecil.
		if (import.meta.env.PUBLIC_DATA !== 'kecil') {
			const { db } = await import('./mocks/db.ts');
			db.pakaiContohBesar();
			// Disusun sekarang supaya permintaan pertama tidak menunggu.
			void db.data;
		}
		await worker.start({
			onUnhandledFrame: 'bypass',
			serviceWorker: { url: ke('/mockServiceWorker.js') }
		});
	}
};

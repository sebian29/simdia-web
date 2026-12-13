import type { ClientInit } from '@sveltejs/kit/hooks';

export const init: ClientInit = async () => {
	// Harus import.meta.env, bukan $app/env/public: konstanta lintas modul membuang
	// pemanggilnya saja, chunk berisi password contoh tetap tertulis di build/.
	if (import.meta.env.PUBLIC_MOCK === '1') {
		const { worker } = await import('./mocks/browser.ts');
		await worker.start({ onUnhandledFrame: 'bypass' });
	}
};

import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Service worker MSW hanya disajikan dan ditulis ke build/ bila PUBLIC_MOCK=1. */
function tiruan(): Plugin {
	const worker = () =>
		readFileSync(createRequire(import.meta.url).resolve('msw/mockServiceWorker.js'));
	let aktif = false;
	let buildProduksi = false;

	return {
		name: 'simdia-tiruan',
		configResolved(config) {
			aktif = config.env.PUBLIC_MOCK === '1';
			buildProduksi = config.command === 'build' && config.mode === 'production';
		},
		// Sisa PUBLIC_MOCK di shell atau .env tidak boleh membawa data contoh ke produksi.
		// Bukan di configResolved: postbuild SvelteKit me-resolve config dengan mode 'production'
		// walaupun build memakai --mode lain.
		buildStart() {
			if (aktif && buildProduksi) {
				throw new Error(
					'PUBLIC_MOCK=1 ditolak untuk build produksi. Kosongkan PUBLIC_MOCK, atau pakai `npm run build -- --mode mock`.'
				);
			}
		},
		configureServer(server) {
			if (!aktif) return;
			server.middlewares.use('/mockServiceWorker.js', (_permintaan, balasan) => {
				balasan.setHeader('Content-Type', 'text/javascript');
				balasan.end(worker());
			});
		},
		generateBundle() {
			if (aktif && this.environment.name === 'client') {
				this.emitFile({ type: 'asset', fileName: 'mockServiceWorker.js', source: worker() });
			}
		}
	};
}

export default defineConfig({
	// PUBLIC_MOCK diganti literal saat transform, sehingga chunk tiruan tidak ikut ditulis.
	envPrefix: ['VITE_', 'PUBLIC_'],
	plugins: [
		tiruan(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ fallback: 'index.html' }),
			// Diisi alur GitHub Pages; kosong berarti situs berada di akar.
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}` }
		})
	],
	test: {
		// e2e/ milik Playwright.
		include: ['src/**/*.test.ts'],
		// Tanpa ini Node memperingatkan saat pencegat MSW menyentuh localStorage.
		execArgv: ['--no-experimental-webstorage']
	}
});

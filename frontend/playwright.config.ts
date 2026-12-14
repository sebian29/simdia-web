import { defineConfig } from '@playwright/test';

// Port sendiri: server dev yang sudah jalan di 5173 bisa saja tanpa mock.
const PORT = 4317;

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'retain-on-failure',
		// Di Windows memakai Edge bawaan, tanpa mengunduh browser.
		channel: process.platform === 'win32' ? 'msedge' : undefined
	},
	webServer: {
		command: `npm run dev -- --port ${PORT} --strictPort`,
		url: `http://localhost:${PORT}`,
		env: { PUBLIC_MOCK: '1', PUBLIC_DATA: 'kecil' }
	}
});

import { expect, test, type Page } from '@playwright/test';

async function masuk(page: Page) {
	await page.goto('/masuk');
	await page.getByLabel('Email').fill('admin@contoh.test');
	await page.getByLabel('Password', { exact: true }).fill('Contoh-sandi-123');
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible();
}

const menu = (page: Page, nama: string) =>
	page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: nama }).click();

test('ekspor barang berjalan di latar belakang dan hasilnya bisa diimpor lagi', async ({ page }) => {
	await masuk(page);
	await menu(page, 'Ekspor & impor');
	const kartu = page.getByRole('region', { name: 'Barang persediaan' });
	await kartu.getByRole('button', { name: 'Ekspor barang persediaan' }).click();
	// Pindah halaman tidak menghentikan proses.
	await menu(page, 'Beranda');
	await menu(page, 'Ekspor & impor');

	const unduhan = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Unduh Excel' }).click();
	const berkas = test.info().outputPath('barang.xlsx');
	await (await unduhan).saveAs(berkas);

	await kartu.getByLabel('Impor barang persediaan').setInputFiles(berkas);
	const proses = page.getByRole('listitem').filter({ hasText: 'barang.xlsx' });
	await expect(proses).toContainText('Selesai');
	await expect(proses).toContainText('0 baru');
	await expect(proses).toContainText('0 gagal');
});

test('ekspor berulang hanya memajang proses terbaru, yang lama masuk riwayat', async ({ page }) => {
	await masuk(page);
	await menu(page, 'Ekspor & impor');
	const tombol = page.getByRole('button', { name: 'Ekspor barang persediaan' });
	const kartuProses = page.getByRole('listitem').filter({ has: page.getByRole('progressbar') });

	for (let n = 0; n < 3; n++) {
		await tombol.click();
		await expect(kartuProses.filter({ hasText: 'Selesai' })).toHaveCount(1);
	}

	await expect(kartuProses).toHaveCount(1);
	await page.getByText('Riwayat sebelumnya (2)').click();
	const unduhan = page.waitForEvent('download');
	await page
		.getByRole('button', { name: /^Unduh Ekspor/ })
		.first()
		.click();
	await unduhan;
});

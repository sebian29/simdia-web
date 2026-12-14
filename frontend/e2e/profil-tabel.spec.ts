import { expect, test, type Page } from '@playwright/test';

// PNG 4x4 satu warna.
const GAMBAR = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAD0lEQVR4nGNgaEhAIOI4AGZDDgEa+V5gAAAAAElFTkSuQmCC',
	'base64'
);

async function masuk(page: Page, email = 'pengguna@contoh.test') {
	await page.goto('/masuk');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill('Contoh-sandi-123');
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible();
}

const akun = (page: Page) => page.getByRole('button', { name: /^Akun / }).click();
const atribut = (page: Page, nama: string) =>
	expect.poll(() => page.evaluate((n) => document.documentElement.dataset[n], nama));
const menu = (page: Page, nama: string) =>
	page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: nama, exact: true }).click();

test('profil: foto tampil di topbar dan tampilan diingat per pengguna', async ({ page }) => {
	await masuk(page);
	await akun(page);
	await page.getByRole('link', { name: 'Profil saya' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Profil saya' })).toBeVisible();

	await page.getByLabel('Unggah foto').setInputFiles({
		name: 'foto.png',
		mimeType: 'image/png',
		buffer: GAMBAR
	});
	await expect(page.getByRole('button', { name: /^Akun / }).locator('img')).toBeVisible();

	await page.getByLabel('Gelap', { exact: true }).check();
	await page.getByLabel('Ungu', { exact: true }).check();
	await atribut(page, 'tema').toBe('gelap');
	await atribut(page, 'aksen').toBe('ungu');

	// Akun lain di peramban yang sama memakai pengaturannya sendiri.
	await akun(page);
	await page.getByRole('button', { name: 'Keluar' }).click();
	await expect(page).toHaveURL(/\/masuk$/);
	await masuk(page, 'pimpinan@contoh.test');
	await atribut(page, 'aksen').toBe('hijau');

	await akun(page);
	await page.getByRole('button', { name: 'Keluar' }).click();
	await expect(page).toHaveURL(/\/masuk$/);
	await masuk(page);
	await atribut(page, 'tema').toBe('gelap');
	await atribut(page, 'aksen').toBe('ungu');
});

test('menu akun ditutup dengan Escape', async ({ page }) => {
	await masuk(page);
	await akun(page);
	await expect(page.getByRole('link', { name: 'Profil saya' })).toBeVisible();

	await page.keyboard.press('Escape');

	await expect(page.getByRole('link', { name: 'Profil saya' })).toBeHidden();
	await expect(page.getByRole('button', { name: /^Akun / })).toBeFocused();
});

test('tabel bisa dicari, disaring, dan diekspor', async ({ page }) => {
	await masuk(page);
	await menu(page, 'Barang');
	const tabel = page.getByRole('table', { name: 'Daftar barang' });
	await expect(tabel.getByRole('row')).not.toHaveCount(0);

	await page.getByLabel('Cari kode, NUSP, atau nama').fill('pulpen');
	await expect(tabel.locator('tbody tr')).toHaveCount(1);

	for (const [pilihan, akhiran] of [
		['Excel (.xlsx)', 'xlsx'],
		['PDF (.pdf)', 'pdf']
	]) {
		await page.getByRole('button', { name: 'Ekspor' }).click();
		const unduhan = page.waitForEvent('download');
		await page.getByRole('button', { name: pilihan }).click();
		expect((await unduhan).suggestedFilename()).toBe(`daftar-barang.${akhiran}`);
	}

	await page.getByRole('button', { name: 'Atur ulang' }).click();
	await page.getByRole('button', { name: /^Saringan/ }).click();
	await page.getByLabel('Saring Satuan dasar').selectOption('rim');
	await expect(page.getByRole('button', { name: 'Saringan (1)' })).toBeVisible();
	await expect(tabel.locator('tbody tr')).toHaveCount(1);
	await expect(tabel).toContainText('Kertas');
});

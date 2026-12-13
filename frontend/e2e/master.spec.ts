import { expect, test, type Page } from '@playwright/test';

async function masuk(page: Page, email: string, menu: string) {
	await page.goto('/masuk');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill('Contoh-sandi-123');
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible();
	await page
		.getByRole('navigation', { name: 'Menu utama' })
		.getByRole('link', { name: menu })
		.click();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

const butir = (page: Page, nama: string | RegExp) => page.getByRole('treeitem', { name: nama });

test('unit tidak bisa dipindah ke bawah turunannya sendiri', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Unit kerja');
	await butir(page, /Dinas Contoh A/).click();
	await page.getByRole('button', { name: 'Ubah', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Ubah unit' });
	await dialog.getByLabel('Induk').selectOption({ label: '00.01.01 UPT Contoh A' });
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog.getByLabel('Induk')).toHaveAccessibleDescription(
		'Induk tidak boleh berasal dari turunannya'
	);

	// Induk yang sah diterima dan pohon ikut berubah.
	await dialog.getByLabel('Induk').selectOption({ label: '00.02 Dinas Contoh B' });
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();
	await expect(butir(page, /Dinas Contoh A/)).toHaveAttribute('aria-level', '3');
});

test('menambah sub unit lalu menonaktifkannya', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Unit kerja');
	await butir(page, /UPT Contoh B/).click();
	await page.getByRole('button', { name: 'Tambah sub unit' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah unit' });
	await dialog.getByLabel('Nama unit').fill('Sekolah Contoh');
	await dialog.getByLabel('Kode lokasi').fill('00.02.01.01');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();
	await expect(butir(page, /Sekolah Contoh/)).toHaveAttribute('aria-level', '4');

	await butir(page, /Sekolah Contoh/).click();
	await page.getByRole('button', { name: 'Ubah', exact: true }).click();
	await page.getByRole('dialog').getByLabel('Aktif').uncheck();
	await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
	await expect(butir(page, /Sekolah Contoh.*nonaktif/)).toBeVisible();
});

test('pohon unit mengikuti pola papan ketik ARIA', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Unit kerja');
	const pohon = page.getByRole('tree', { name: 'Unit kerja' });
	const pemda = butir(page, /Pemerintah Daerah/);
	await expect(pemda).toHaveAttribute('aria-expanded', 'true');
	// Hanya satu butir yang masuk urutan Tab.
	await expect(pohon.locator('[tabindex="0"]')).toHaveCount(1);

	await pemda.focus();
	await page.keyboard.press('ArrowDown');
	await expect(butir(page, /Dinas Contoh A/)).toBeFocused();
	await expect(butir(page, /Dinas Contoh A/)).not.toHaveCSS('outline-style', 'none');
	await page.keyboard.press('ArrowRight');
	await expect(butir(page, /UPT Contoh A/)).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(butir(page, /Dinas Contoh A/)).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(butir(page, /Dinas Contoh A/)).toHaveAttribute('aria-expanded', 'false');
	await expect(butir(page, /UPT Contoh A/)).toHaveCount(0);
	await page.keyboard.press('ArrowRight');
	await expect(butir(page, /UPT Contoh A/)).toBeVisible();
	await page.keyboard.press('End');
	await expect(butir(page, /UPT Contoh B/)).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await expect(butir(page, /Dinas Contoh B/)).toBeFocused();
	await page.keyboard.press('Home');
	await expect(pemda).toBeFocused();
	await page.keyboard.press('End');
	await page.keyboard.press('Enter');
	await expect(butir(page, /UPT Contoh B/)).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('heading', { level: 2, name: 'UPT Contoh B' })).toBeVisible();
});

test('kodefikasi dimuat per simpul dan bisa ditambah', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Kodefikasi');
	const akar = butir(page, /^1 Aset/);
	await expect(akar).toHaveAttribute('aria-expanded', 'false');
	await expect(page.getByRole('treeitem')).toHaveCount(1);

	await akar.focus();
	for (const nama of [/Aset Lancar/, /Persediaan/, /Barang Pakai Habis/]) {
		await page.keyboard.press('ArrowRight');
		await expect(butir(page, nama)).toBeVisible();
		await page.keyboard.press('ArrowRight');
		await expect(butir(page, nama)).toBeFocused();
	}

	await page.keyboard.press('Enter');
	await page.getByRole('button', { name: 'Tambah turunan' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah kode barang' });
	await dialog.getByLabel('Kode', { exact: true }).fill('1.1.7.01.04');
	await dialog.getByLabel('Nama').fill('Obat-obatan');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();
	await expect(butir(page, /Obat-obatan/)).toBeVisible();
});

test('menambah barang dengan konversi satuan; faktor nol ditolak', async ({ page }) => {
	await masuk(page, 'pengguna@contoh.test', 'Barang');
	await page.getByRole('button', { name: 'Tambah barang' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah barang' });

	await dialog.getByRole('treeitem', { name: /Barang Pakai Habis/ }).press('ArrowRight');
	await dialog.getByRole('treeitem', { name: /Alat dan Bahan/ }).click();
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog.getByText('Pilih kode barang tingkat 7')).toBeVisible();

	await dialog.getByRole('treeitem', { name: /Alat dan Bahan/ }).press('ArrowRight');
	await dialog.getByRole('treeitem', { name: /Alat Tulis Kantor/ }).press('ArrowRight');
	await dialog.getByRole('treeitem', { name: /001 Alat Tulis$/ }).press('Enter');
	await dialog.getByLabel('Nama barang').fill('Spidol');
	await dialog.getByLabel('Satuan dasar').fill('pcs');
	await dialog.getByRole('button', { name: 'Tambah satuan' }).click();
	await dialog.getByLabel('Satuan 1', { exact: true }).fill('box');
	await dialog.getByLabel('Isi satuan 1').fill('0');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog.getByLabel('Isi satuan 1')).toHaveAccessibleDescription(/lebih dari nol/);

	await dialog.getByLabel('Isi satuan 1').fill('12');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();
	const baris = page.getByRole('row').filter({ hasText: 'Spidol' });
	await expect(baris).toContainText('1 box = 12 pcs');
	await expect(baris).toContainText('0002');
});

test('tanpa hak kelola tidak ada tombol ubah', async ({ page }) => {
	await masuk(page, 'pimpinan@contoh.test', 'Barang');
	await expect(page.getByRole('row').filter({ hasText: 'Pulpen' })).toContainText(
		'1 box = 12 pcs'
	);
	await expect(page.getByRole('button', { name: /Tambah|Ubah/ })).toHaveCount(0);
});

test('tambah barang tanpa cabang persediaan aktif menampilkan penjelasan', async ({ page }) => {
	await masuk(page, 'pengguna@contoh.test', 'Barang');
	await expect(page.getByRole('heading', { name: 'Barang persediaan' })).toBeVisible();
	await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('simdia.mock.v3')!);
		data.kodeBarang.find((k: { kode: string }) => k.kode === '1.1.7').aktif = false;
		localStorage.setItem('simdia.mock.v3', JSON.stringify(data));
	});
	await page.reload();
	await page.getByRole('button', { name: 'Tambah barang' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah barang' });
	await expect(dialog).toContainText('cabang 1.1.7 Persediaan belum ada atau nonaktif');
	await expect(dialog.getByRole('tree')).toHaveCount(0);
});

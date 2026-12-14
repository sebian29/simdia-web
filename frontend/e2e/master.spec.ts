import { expect, test, type Page } from '@playwright/test';

async function masuk(page: Page, email: string, menu: string) {
	await page.goto('/masuk');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill('Contoh-sandi-123');
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible();
	await page
		.getByRole('navigation', { name: 'Menu utama' })
		.getByRole('link', { name: menu, exact: true })
		.click();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

const baris = (page: Page, teks: string | RegExp) =>
	page.getByRole('row').filter({ hasText: teks });

test('unit disaring per jenis dan dicari', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Unit kerja');
	await page.getByRole('button', { name: 'Tabel', exact: true }).click();
	await expect(baris(page, 'Dinas Contoh A').first()).toBeVisible();

	const tab = page.getByRole('group', { name: 'Jenis unit' });
	await tab.getByRole('button', { name: /^Sub unit|^Kuasa pengguna/ }).first().click();
	await expect(page.getByRole('button', { name: 'Dinas Contoh A', exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'UPT Contoh A', exact: true })).toBeVisible();

	await tab.getByRole('button', { name: /^Semua/ }).click();
	await page.getByLabel('Cari kode, nama, atau induk').fill('dinas contoh b');
	await expect(page.getByRole('button', { name: 'Dinas Contoh A', exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Dinas Contoh B', exact: true })).toBeVisible();
});

test('unit tidak bisa dipindah ke bawah turunannya sendiri', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Unit kerja');
	await page.getByRole('button', { name: 'Tabel', exact: true }).click();
	await page.getByRole('button', { name: 'Rincian Dinas Contoh A' }).click();
	await page.getByRole('button', { name: 'Ubah', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Ubah unit' });
	await dialog.getByLabel('Induk').selectOption({ label: '00.01.01 UPT Contoh A' });
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog.getByLabel('Induk')).toHaveAccessibleDescription(
		'Induk tidak boleh berasal dari turunannya'
	);

	// Induk yang sah diterima dan tabel ikut berubah.
	await dialog.getByLabel('Induk').selectOption({ label: '00.02 Dinas Contoh B' });
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();
	await expect(
		baris(page, 'Dinas Contoh A').filter({ has: page.getByLabel('Rincian Dinas Contoh A') })
	).toContainText('Dinas Contoh B');
});

test('menambah sub unit lalu menonaktifkannya', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Unit kerja');
	await page.getByRole('button', { name: 'Tabel', exact: true }).click();
	await page.getByRole('button', { name: 'Rincian UPT Contoh B' }).click();
	await page.getByRole('button', { name: 'Tambah sub unit' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah unit' });
	await dialog.getByLabel('Nama unit').fill('Sekolah Contoh');
	await dialog.getByLabel('Kode lokasi').fill('00.02.01.01');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();
	await expect(baris(page, 'Sekolah Contoh')).toContainText('UPT Contoh B');

	await page.getByRole('button', { name: 'Rincian Sekolah Contoh' }).click();
	await page.getByRole('button', { name: 'Ubah', exact: true }).click();
	await page.getByRole('dialog').getByLabel('Aktif').uncheck();
	await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
	await expect(baris(page, 'Sekolah Contoh')).toContainText('Nonaktif');
});

test('kodefikasi ditelusuri per tingkat, dicari, dan bisa ditambah', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Kodefikasi');
	const jalur = page.getByRole('navigation', { name: 'Jalur kode' });
	// Cabang persediaan langsung terbuka, melewati tingkat yang hanya berisi satu cabang.
	await expect(jalur.locator('[aria-current="location"]')).toContainText('1.1.7.01');

	await jalur.getByRole('button', { name: 'Semua akun' }).click();
	await page.getByRole('button', { name: 'Buka 1 Aset' }).click();
	await expect(jalur.getByRole('button', { name: /Aset$/ })).toBeVisible();

	await page.getByLabel('Cari kode atau nama di semua tingkat').fill('barang pakai habis');
	await page.getByRole('button', { name: /^Buka 1\.1\.7\.01 / }).click();
	await expect(jalur.getByRole('button', { name: /1\.1\.7\.01/ })).toHaveAttribute(
		'aria-current',
		'location'
	);

	await page.getByRole('button', { name: 'Tambah turunan', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah kode barang' });
	await dialog.getByLabel('Kode', { exact: true }).fill('1.1.7.01.04');
	await dialog.getByLabel('Nama').fill('Obat-obatan');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();
	await expect(baris(page, '1.1.7.01.04')).toContainText('Obat-obatan');
});

test('kode barang dicari dan dipilih dengan papan ketik', async ({ page }) => {
	await masuk(page, 'pengguna@contoh.test', 'Barang');
	await page.getByRole('button', { name: 'Tambah barang' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah barang' });
	const cari = dialog.getByLabel('Cari kode atau nama kode');

	await cari.fill('tidak ada kode begini');
	await expect(dialog).toContainText('Tidak ada kode yang cocok');
	await cari.fill('alat tulis');
	// Enter di kotak cari tidak mengirim formulir.
	await cari.press('Enter');
	await expect(dialog.getByText('Pilih kode barang')).toHaveCount(0);

	const pilihan = dialog.getByRole('radio', { name: /001 Alat Tulis$/ });
	await expect(pilihan).toBeVisible();
	await cari.press('Tab');
	await expect(dialog.getByRole('radio').first()).toBeFocused();
	await expect(dialog.getByRole('radio').first()).not.toHaveCSS('outline-style', 'none');
	await page.keyboard.press('Space');
	await expect(dialog).toContainText('Dipilih: 1.1.7.');

	// Pilihan bertahan walau pencarian berubah.
	await cari.fill('tidak ada kode begini');
	await expect(dialog).toContainText('Dipilih: 1.1.7.');
});

test('master satuan menyeragamkan pilihan di formulir barang', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Satuan barang');
	await page.getByRole('button', { name: 'Tambah satuan' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah satuan' });
	await dialog.getByLabel('Nama satuan').fill('PCS');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog.getByLabel('Nama satuan')).toHaveAccessibleDescription(/sudah/i);
	await dialog.getByLabel('Nama satuan').fill('sak');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();

	await page.getByLabel('Cari satuan').fill('sak');
	await expect(baris(page, 'sak')).toContainText('Aktif');
	await page.getByRole('button', { name: 'Ubah satuan sak' }).click();
	await page.getByRole('dialog').getByLabel('Aktif').uncheck();
	await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
	await expect(baris(page, 'sak')).toContainText('Nonaktif');

	await page.getByRole('link', { name: 'Barang', exact: true }).click();
	await page.getByRole('button', { name: 'Tambah barang' }).click();
	const pilihan = page.getByRole('dialog').getByLabel('Satuan dasar').locator('option');
	await expect(pilihan.filter({ hasText: /^pcs$/ })).toHaveCount(1);
	await expect(pilihan.filter({ hasText: /^sak$/ })).toHaveCount(0);
});

test('menambah barang dengan konversi satuan; faktor nol ditolak', async ({ page }) => {
	await masuk(page, 'pengguna@contoh.test', 'Barang');
	await page.getByRole('button', { name: 'Tambah barang' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah barang' });

	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog.getByLabel('Cari kode atau nama kode')).toHaveAccessibleDescription(
		'Pilih kode barang'
	);
	await expect(dialog.getByLabel('Cari kode atau nama kode')).toBeFocused();

	await dialog.getByRole('radio', { name: /001 Alat Tulis$/ }).check();
	await dialog.getByLabel('Nama barang').fill('Spidol');
	await dialog.getByLabel('Satuan dasar').selectOption('pcs');
	await dialog.getByRole('button', { name: 'Tambah satuan' }).click();
	await dialog.getByLabel('Satuan 1', { exact: true }).selectOption('box');
	await dialog.getByLabel('Isi satuan 1').fill('0');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog.getByLabel('Isi satuan 1')).toHaveAccessibleDescription(/lebih dari nol/);

	await dialog.getByLabel('Isi satuan 1').fill('12');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toBeHidden();
	await expect(baris(page, 'Spidol')).toContainText('1 box = 12 pcs');
	await expect(baris(page, 'Spidol')).toContainText('0002');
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
		const data = JSON.parse(localStorage.getItem('simdia.mock.v5')!);
		data.kodeBarang.find((k: { kode: string }) => k.kode === '1.1.7').aktif = false;
		localStorage.setItem('simdia.mock.v5', JSON.stringify(data));
	});
	await page.reload();
	await page.getByRole('button', { name: 'Tambah barang' }).click();
	const dialog = page.getByRole('dialog', { name: 'Tambah barang' });
	await expect(dialog).toContainText('cabang 1.1.7 Persediaan belum ada atau nonaktif');
	await expect(dialog.getByRole('radio')).toHaveCount(0);
});

test('susunan unit berjenjang dapat dicari dan sub unit dibuka', async ({ page }) => {
	await masuk(page, 'admin@contoh.test', 'Unit kerja');
	await expect(page.getByText('Tanpa bidang urusan')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'UPT Contoh A', exact: true })).toHaveCount(0);
	await page.getByRole('button', { name: 'Sub satuan kerja Dinas Contoh A' }).click();
	await expect(page.getByRole('button', { name: 'UPT Contoh A', exact: true })).toBeVisible();

	await page.getByLabel('Cari satuan kerja').fill('contoh b');
	await expect(page.getByRole('button', { name: 'Dinas Contoh A', exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'UPT Contoh B', exact: true })).toBeVisible();
});

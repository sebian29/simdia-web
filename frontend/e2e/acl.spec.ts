import { expect, test, type Page } from '@playwright/test';

const SANDI = 'Contoh-sandi-123';

async function masuk(page: Page, email: string, password = SANDI) {
	await page.goto('/masuk');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible();
}

async function keluar(page: Page) {
	await page.getByRole('button', { name: /^Akun / }).click();
	await page.getByRole('button', { name: 'Keluar' }).click();
	await expect(page).toHaveURL(/\/masuk$/);
}

async function buka(page: Page, menu: string) {
	await page
		.getByRole('navigation', { name: 'Menu utama' })
		.getByRole('link', { name: menu, exact: true })
		.click();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

const baris = (page: Page, teks: string) => page.getByRole('row').filter({ hasText: teks });

/** Menahan atau menggagalkan fetch di halaman; route Playwright tidak melihat balasan service worker. */
async function ganggu(page: Page, jalur: string, cara: 'tahan' | 'gagal') {
	await page.evaluate(
		([jalur, cara]) => {
			const asli = window.fetch;
			const w = window as unknown as { pulihkan: () => void };
			w.pulihkan = () => (window.fetch = asli);
			window.fetch = async (...argumen) => {
				if (argumen[0] instanceof Request && argumen[0].url.includes(jalur)) {
					if (cara === 'gagal') throw new TypeError('putus');
					await new Promise((selesai) => setTimeout(selesai, 2000));
				}
				return asli(...argumen);
			};
		},
		[jalur, cara] as const
	);
}

test('administrator menyetujui akun, akun bisa masuk, dan tercatat di audit', async ({ page }) => {
	await page.goto('/daftar');
	await page.getByLabel('Nama lengkap').fill('Pendaftar Baru');
	await page.getByLabel('NIP').fill('199001012015011001');
	await page.getByLabel('Email').fill('baru@contoh.test');
	await page.getByLabel('Unit kerja').selectOption({ label: 'UPT Contoh A' });
	await page.getByLabel('Password', { exact: true }).fill('sandi-panjang-123');
	await page.getByRole('button', { name: 'Daftar' }).click();
	await expect(page.getByRole('status')).toContainText('menunggu persetujuan');

	await masuk(page, 'admin@contoh.test');
	await buka(page, 'Pengguna');
	await expect(baris(page, 'Pendaftar Baru')).toContainText('Menunggu');
	await page.getByRole('button', { name: 'Setujui Pendaftar Baru' }).click();

	const dialog = page.getByRole('dialog', { name: 'Setujui Pendaftar Baru' });
	await dialog.getByRole('button', { name: 'Setujui', exact: true }).click();
	await expect(dialog.getByLabel('Peran')).toHaveAccessibleDescription(/Pilih peran/);
	await dialog.getByLabel('Peran').selectOption('PENGURUS_PEMBANTU');
	await dialog.getByLabel('Unit kerja').selectOption({ label: 'UPT Contoh A' });
	await dialog.getByRole('button', { name: 'Setujui', exact: true }).click();

	await expect(dialog).toBeHidden();
	await expect(baris(page, 'Pendaftar Baru')).toContainText('Aktif');
	await expect(baris(page, 'Pendaftar Baru')).toContainText('Pengurus Barang Pembantu');
	// Tombol pembuka sudah hilang dari tabel; fokus tidak boleh jatuh ke body.
	await expect(page.locator('#isi')).toBeFocused();

	await keluar(page);
	await masuk(page, 'baru@contoh.test', 'sandi-panjang-123');
	await keluar(page);

	await masuk(page, 'admin@contoh.test');
	await buka(page, 'Log audit');
	const disetujui = baris(page, 'PENGGUNA_DISETUJUI');
	await expect(disetujui).toContainText('admin@contoh.test');
	await disetujui.getByRole('button', { name: /^Rincian/ }).click();
	const rincian = page.getByRole('dialog');
	await expect(rincian).toContainText('MENUNGGU');
	await expect(rincian).toContainText('PENGURUS_PEMBANTU');
	await expect(rincian).not.toContainText('sandi-panjang-123');
});

test('tanpa hak, halaman yang dibuka langsung ditolak', async ({ page }) => {
	await masuk(page, 'pembantu@contoh.test');

	for (const jalur of ['/pengguna', '/peran', '/audit']) {
		await page.goto(jalur);
		await expect(page.getByRole('alert')).toContainText(
			'Anda tidak berhak membuka halaman ini'
		);
		await expect(page.getByRole('table')).toHaveCount(0);
	}
});

test('dialog menjebak fokus, tutup dengan Escape, dan fokus kembali', async ({ page }) => {
	await masuk(page, 'admin@contoh.test');
	await buka(page, 'Pengguna');
	const pembuka = page.getByRole('button', { name: 'Ubah peran Contoh Pimpinan' });
	await pembuka.click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByLabel('Peran')).toBeFocused();

	const fokusDiDialog = () =>
		page.evaluate(() => document.activeElement?.closest('dialog') !== null);
	for (let i = 0; i < 10; i++) {
		await page.keyboard.press('Tab');
		expect(await fokusDiDialog()).toBe(true);
	}
	for (let i = 0; i < 10; i++) {
		await page.keyboard.press('Shift+Tab');
		expect(await fokusDiDialog()).toBe(true);
	}

	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(pembuka).toBeFocused();

	// Escape kedua kali berturut-turut tidak boleh membuat keadaan halaman tertinggal.
	await pembuka.click();
	await expect(dialog).toBeVisible();
	await page.keyboard.press('Escape');
	await pembuka.click();
	await expect(dialog).toBeVisible();
});

test('administrator terakhir tidak bisa dinonaktifkan', async ({ page }) => {
	await masuk(page, 'admin@contoh.test');
	await buka(page, 'Pengguna');
	await page.getByRole('button', { name: 'Nonaktifkan Contoh Administrator' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('button', { name: 'Batal' })).toBeFocused();
	await dialog.getByRole('button', { name: 'Nonaktifkan', exact: true }).click();

	await expect(dialog.getByRole('alert')).toContainText('Administrator aktif terakhir');
	await dialog.getByRole('button', { name: 'Batal' }).click();
	await expect(baris(page, 'Contoh Administrator')).toContainText('Aktif');
});

test('administrator menambah dan mengubah peran', async ({ page }) => {
	await masuk(page, 'admin@contoh.test');
	await buka(page, 'Peran');
	await page.getByRole('button', { name: 'Tambah peran' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Kode', { exact: true }).fill('PEMERIKSA');
	await dialog.getByLabel('Nama', { exact: true }).fill('Pemeriksa');
	await dialog.getByLabel('audit:baca').check();
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(baris(page, 'PEMERIKSA')).toContainText('audit:baca');

	await page.getByRole('button', { name: 'Ubah Pemeriksa' }).click();
	await dialog.getByLabel('Nama', { exact: true }).fill('Pemeriksa Internal');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(baris(page, 'PEMERIKSA')).toContainText('Pemeriksa Internal');
});

test('tabel menampilkan keadaan memuat, galat, dan kosong', async ({ page }) => {
	await masuk(page, 'admin@contoh.test');

	await ganggu(page, '/api/pengguna', 'tahan');
	await buka(page, 'Pengguna');
	await expect(page.getByRole('status')).toHaveText('Memuat data...');
	await expect(baris(page, 'Contoh Auditor')).toBeVisible({ timeout: 10_000 });
	await page.evaluate(() => (window as unknown as { pulihkan: () => void }).pulihkan());

	await ganggu(page, '/api/audit', 'gagal');
	await buka(page, 'Log audit');
	await expect(page.getByRole('alert')).toContainText('Tidak dapat menghubungi server');
	await page.evaluate(() => (window as unknown as { pulihkan: () => void }).pulihkan());
	await page.getByRole('button', { name: 'Coba lagi' }).click();
	await expect(baris(page, 'LOGIN_BERHASIL')).toBeVisible();

	await page.getByLabel('Cari', { exact: true }).fill('tidak-ada-sama-sekali');
	await expect(page.getByText('Tidak ada baris yang cocok dengan saringan.')).toBeVisible();
});

test('tabel berpindah halaman', async ({ page }) => {
	await masuk(page, 'admin@contoh.test');
	await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('simdia.mock.v4')!);
		const contoh = data.pengguna[0];
		for (let i = 10; i < 30; i++) {
			data.pengguna.push({ ...contoh, id: `p-${i}`, nama: `Zulu ${i}`, email: `z${i}@contoh.test` });
		}
		localStorage.setItem('simdia.mock.v4', JSON.stringify(data));
	});
	await page.goto('/pengguna');
	const halaman = page.getByRole('navigation', { name: 'Halaman Daftar pengguna' });
	await expect(halaman).toContainText('Halaman 1 dari 2 (26 baris)');
	const berikutnya = halaman.getByRole('button', { name: 'Berikutnya' });

	await berikutnya.click();

	await expect(halaman).toContainText('Halaman 2 dari 2');
	await expect(baris(page, 'Zulu 29')).toBeVisible();
	await expect(berikutnya).toHaveAttribute('aria-disabled', 'true');
	await expect(berikutnya).toBeFocused();
});

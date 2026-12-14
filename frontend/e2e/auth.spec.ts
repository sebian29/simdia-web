import { expect, test, type Page } from '@playwright/test';

const SANDI = 'Contoh-sandi-123';
const KUNCI = 'simdia.mock.v4';

async function masuk(page: Page, email: string, password = SANDI) {
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Masuk' }).click();
}

const beranda = (page: Page) => page.getByRole('heading', { name: 'Beranda' });

/** Mengubah data mock tersimpan; muat ulang halaman sesudahnya agar terbaca. */
async function ubahAkun(page: Page, email: string, ubahan: Record<string, unknown>) {
	await page.evaluate(
		([kunci, email, ubahan]) => {
			const data = JSON.parse(localStorage.getItem(kunci)!);
			Object.assign(
				data.pengguna.find((p: { email: string }) => p.email === email),
				ubahan
			);
			localStorage.setItem(kunci, JSON.stringify(data));
		},
		[KUNCI, email, ubahan] as const
	);
}

test('akun baru menunggu persetujuan', async ({ page }) => {
	await page.goto('/daftar');
	await page.getByLabel('Nama lengkap').fill('Pendaftar Baru');
	await page.getByLabel('NIP').fill('199001012015011001');
	await page.getByLabel('Email').fill('baru@contoh.test');
	await page.getByLabel('Unit kerja').selectOption({ label: 'Dinas Contoh A' });
	await page.getByLabel('Password', { exact: true }).fill('sandi-panjang-123');
	await page.getByRole('button', { name: 'Daftar' }).click();
	await expect(page.getByRole('status')).toContainText('menunggu persetujuan');

	await page.getByRole('link', { name: 'Masuk' }).click();
	await masuk(page, 'baru@contoh.test', 'sandi-panjang-123');

	await expect(page.getByRole('alert')).toContainText('menunggu persetujuan');
	await expect(page).toHaveURL(/\/masuk$/);
});

test('isian salah ditampilkan per isian dan fokus ke yang pertama', async ({ page }) => {
	await page.goto('/daftar');
	await page.getByLabel('NIP').fill('123');
	await page.getByLabel('NIP').press('Enter');

	await expect(page.getByLabel('NIP')).toHaveAccessibleDescription(/NIP harus 18 digit/);
	await expect(page.getByLabel('Password', { exact: true })).toHaveAccessibleDescription(
		/Minimal 12 karakter/
	);
	await expect(page.getByLabel('Nama lengkap')).toBeFocused();
});

test('login salah', async ({ page }) => {
	await page.goto('/masuk');
	await masuk(page, 'pimpinan@contoh.test', 'sandi-yang-salah');

	await expect(page.getByRole('alert')).toHaveText('Email atau password salah');
});

test('tombol kirim nonaktif selama permintaan berjalan', async ({ page }) => {
	await page.goto('/masuk');
	// Balasan ditahan di halaman: route Playwright tidak melihat permintaan yang dijawab service worker.
	await page.evaluate(() => {
		const asli = window.fetch;
		window.fetch = async (...argumen) => {
			await new Promise((selesai) => setTimeout(selesai, 1500));
			return asli(...argumen);
		};
	});
	await masuk(page, 'pimpinan@contoh.test');

	await expect(page.getByRole('button', { name: 'Masuk' })).toBeDisabled();
	await expect(beranda(page)).toBeVisible({ timeout: 10_000 });
});

test('rute terlindung mengarahkan ke masuk lalu kembali, menu sesuai hak', async ({ page }) => {
	await page.goto('/?dari=tautan');
	await expect(page).toHaveURL(/\/masuk\?lanjut=%2F%3Fdari%3Dtautan$/);

	await masuk(page, 'pimpinan@contoh.test');

	await expect(page).toHaveURL(/\/\?dari=tautan$/);
	await expect(beranda(page)).toBeVisible();
	const menu = page.getByRole('navigation', { name: 'Menu utama' });
	await expect(menu.getByRole('link', { name: 'Laporan' })).toBeVisible();
	await expect(menu.getByRole('link', { name: 'Pengguna' })).toHaveCount(0);

	await page.reload();
	await expect(beranda(page)).toBeVisible();

	await page.getByRole('button', { name: /^Akun / }).click();
	await page.getByRole('button', { name: 'Keluar' }).click();
	await expect(page).toHaveURL(/\/masuk$/);
	await page.goto('/');
	await expect(page).toHaveURL(/\/masuk\?lanjut=%2F$/);
});

test('isi terlindung tidak pernah tampil tanpa sesi', async ({ page }) => {
	await page.addInitScript(() => {
		new MutationObserver(() => {
			if (document.querySelector('#isi, #navigasi')) sessionStorage.setItem('bocor', '1');
		}).observe(document, { childList: true, subtree: true });
	});

	await page.goto('/');

	await expect(page).toHaveURL(/\/masuk\?lanjut=%2F$/);
	expect(await page.evaluate(() => sessionStorage.getItem('bocor'))).toBeNull();
});

test('lanjut ke situs lain diabaikan', async ({ page }) => {
	await page.goto('/masuk?lanjut=%2F%2Fjahat.example%2F');
	await masuk(page, 'pimpinan@contoh.test');

	await expect(beranda(page)).toBeVisible();
	expect(new URL(page.url()).host).toBe('localhost:4317');
});

test('lupa password tidak membocorkan email', async ({ page }) => {
	await page.goto('/lupa-password');
	await page.getByLabel('Email').fill('tidak-terdaftar@contoh.test');
	await page.getByRole('button', { name: 'Kirim tautan reset' }).click();

	await expect(page.getByRole('status')).toContainText('Jika email terdaftar');
});

test('reset password lewat tautan', async ({ page }) => {
	await page.goto('/lupa-password');
	await page.getByLabel('Email').fill('pimpinan@contoh.test');
	await page.getByRole('button', { name: 'Kirim tautan reset' }).click();
	await expect(page.getByRole('status')).toContainText('Jika email terdaftar');
	const token = await page.evaluate(
		(kunci) => JSON.parse(localStorage.getItem(kunci)!).tokenReset[0].token as string,
		KUNCI
	);

	await page.goto(`/reset-password?token=${token}`);
	await page.getByLabel('Password baru').fill('sandi-baru-sekali');
	await page.getByRole('button', { name: 'Simpan password' }).click();
	await expect(page.getByRole('status')).toContainText('Password sudah diganti');

	await page.getByRole('link', { name: 'Masuk' }).click();
	await masuk(page, 'pimpinan@contoh.test', 'sandi-baru-sekali');
	await expect(beranda(page)).toBeVisible();
});

test('reset password tanpa token atau dengan token salah', async ({ page }) => {
	await page.goto('/reset-password');
	await expect(page.getByRole('alert')).toContainText('Tautan reset tidak lengkap');

	await page.goto('/reset-password?token=ngawur');
	await page.getByLabel('Password baru').fill('sandi-baru-sekali');
	await page.getByRole('button', { name: 'Simpan password' }).click();
	await expect(page.getByRole('alert')).toContainText('Tautan reset');
});

test('wajib ganti password sebelum membuka aplikasi', async ({ page }) => {
	await page.goto('/masuk');
	await masuk(page, 'pimpinan@contoh.test');
	await expect(beranda(page)).toBeVisible();
	await ubahAkun(page, 'pimpinan@contoh.test', { wajibGantiPassword: true });

	await page.goto('/?asal=1');
	await expect(page).toHaveURL(/\/ganti-password\?lanjut=%2F%3Fasal%3D1$/);
	await expect(beranda(page)).toHaveCount(0);

	await page.getByLabel('Password lama').fill('salah');
	await page.getByLabel('Password baru').fill('sandi-baru-sekali');
	await page.getByRole('button', { name: 'Simpan password' }).click();
	await expect(page.getByLabel('Password lama')).toHaveAccessibleDescription(
		/Password lama salah/
	);

	await page.getByLabel('Password lama').fill(SANDI);
	await page.getByLabel('Password baru').fill(SANDI);
	await page.getByRole('button', { name: 'Simpan password' }).click();
	await expect(page.getByLabel('Password baru')).toHaveAccessibleDescription(
		/Harus berbeda dari password lama/
	);

	await page.getByLabel('Password baru').fill('sandi-baru-sekali');
	await page.getByRole('button', { name: 'Simpan password' }).click();
	await expect(page).toHaveURL(/\/\?asal=1$/);
	await expect(beranda(page)).toBeVisible();
});

test('ganti password tanpa sesi diarahkan ke masuk', async ({ page }) => {
	await page.goto('/ganti-password');

	await expect(page).toHaveURL(/\/masuk\?lanjut=%2Fganti-password$/);
});

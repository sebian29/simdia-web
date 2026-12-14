import { expect, test, type Page } from '@playwright/test';

// Semester hanya bisa ditutup sesudah berakhir, jadi "hari ini" harus tetap.
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-14T05:00:00Z')));

async function masuk(page: Page, email = 'pengguna@contoh.test') {
	await page.goto('/masuk');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill('Contoh-sandi-123');
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible();
}

async function gantiAkun(page: Page, email: string) {
	await page.getByRole('button', { name: /^Akun / }).click();
	await page.getByRole('button', { name: 'Keluar' }).click();
	await expect(page.getByLabel('Email')).toBeVisible();
	await masuk(page, email);
}

const menu = (page: Page, nama: string) =>
	page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: nama, exact: true }).click();

const judul = (page: Page, nama: string) =>
	expect(page.getByRole('heading', { level: 1, name: nama })).toBeVisible();

async function catat(
	page: Page,
	jenis: 'Pembelian' | 'Penyaluran',
	nomor: string,
	tanggal: string,
	qty: string,
	harga = ''
) {
	await menu(page, 'Transaksi');
	await page.getByRole('link', { name: 'Transaksi baru' }).click();
	await judul(page, 'Transaksi baru');
	await page.getByLabel('Jenis transaksi').selectOption({ label: jenis });
	await page.getByLabel('Tanggal', { exact: true }).fill(tanggal);
	await page.getByLabel('Nomor dokumen').fill(nomor);
	if (jenis === 'Penyaluran') await page.getByLabel('Penerima').fill('Bidang Umum');
	const baris = page.getByRole('group', { name: 'Baris 1' });
	await baris.getByRole('combobox', { name: 'Barang' }).fill('Pulpen');
	await baris.getByRole('option', { name: 'Pulpen', exact: true }).click();
	await baris.getByLabel('Satuan', { exact: true }).selectOption('pcs');
	await baris.getByLabel('Jumlah', { exact: true }).fill(qty);
	if (harga) await baris.getByLabel('Harga satuan').fill(harga);
	await page.getByRole('button', { name: 'Simpan' }).click();
}

const tercatat = (page: Page, nomor: string) => judul(page, `Transaksi ${nomor}`);

async function beli(page: Page, nomor: string, tanggal: string, qty: string, harga: string) {
	await catat(page, 'Pembelian', nomor, tanggal, qty, harga);
	await tercatat(page, nomor);
}

async function opname(page: Page, fisik: string, nomorBa: string, asal?: RegExp) {
	await menu(page, 'Stock opname');
	await judul(page, 'Stock opname');
	await page.getByLabel('Unit kerja', { exact: true }).selectOption({ label: 'Dinas Contoh A' });
	await page.getByLabel('Tahun').fill('2026');
	await page.getByLabel('Semester', { exact: true }).selectOption({ label: 'Semester I' });
	await page.getByLabel('Tanggal opname').fill('2026-06-30');
	await page.getByRole('button', { name: 'Buat opname' }).click();
	await judul(page, 'Stock opname Semester I 2026');

	await page.getByLabel('Fisik Pulpen').fill(fisik);
	if (asal) {
		const pilihan = page.getByLabel('Asal kelebihan Pulpen');
		const teks = await pilihan.getByRole('option', { name: asal }).textContent();
		await pilihan.selectOption({ label: teks!.trim() });
	}
	await page.getByRole('button', { name: 'Simpan hasil hitung' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Hasil hitung tersimpan' })).toBeVisible();
	await page.getByRole('button', { name: 'Sahkan opname' }).click();
	const dialog = page.getByRole('dialog', { name: 'Sahkan opname' });
	await dialog.getByLabel('Nomor berita acara').fill(nomorBa);
	await dialog.getByRole('button', { name: 'Ya, sahkan' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('main')).toContainText('Disahkan');
}

async function aturPeriode(page: Page, unit: string) {
	await menu(page, 'Periode');
	await judul(page, 'Periode');
	await page.getByLabel('Unit kerja').selectOption({ label: unit });
	await page.getByLabel('Tahun').fill('2026');
	await page.getByLabel('Semester', { exact: true }).selectOption({ label: 'Semester I' });
	await page.getByRole('button', { name: 'Tutup semester' }).click();
}

async function bukaLaporan(page: Page, nama: string, periode = 'Semester I') {
	await menu(page, 'Laporan');
	await page.getByRole('main').getByRole('link', { name: nama, exact: true }).click();
	await judul(page, nama);
	await page.getByLabel('Unit kerja', { exact: true }).selectOption({ label: 'Dinas Contoh A' });
	await page.getByLabel('Tahun', { exact: true }).selectOption('2026');
	await page.getByLabel(periode, { exact: true }).check();
}

/** "1.070.000,50" menjadi 107000050 sen. */
const sen = (teks: string) => Math.round(Number(teks.replaceAll('.', '').replace(',', '.')) * 100);

test('opname yang kurang 2 dari buku membuat koreksi kurang 2 setelah disahkan', async ({
	page
}) => {
	await masuk(page);
	await beli(page, 'BELI-001', '2026-03-01', '10', '1000');

	await opname(page, '8', 'BA-001');

	await menu(page, 'Transaksi');
	const baris = page.getByRole('row').filter({ hasText: 'BA-001' });
	await expect(baris).toContainText('Koreksi kurang');
	await baris.getByRole('link', { name: 'Rincian BA-001' }).click();
	await expect(page.getByRole('main')).toContainText('Jumlah 2 pcs');
	await expect(page.getByRole('main')).toContainText('Koreksi hasil stock opname');
	await expect(page.getByRole('button', { name: 'Batalkan transaksi' })).toHaveCount(0);
});

test('kelebihan yang dipilih asalnya dinilai dengan harga beli aslinya', async ({ page }) => {
	await masuk(page);
	await beli(page, 'BELI-001', '2026-03-01', '10', '1000');
	await catat(page, 'Penyaluran', 'KLR-001', '2026-03-02', '5');
	await tercatat(page, 'KLR-001');
	await beli(page, 'BELI-002', '2026-04-01', '10', '1500');

	await opname(page, '17', 'BA-002', /KLR-001/);
	await expect(page.getByRole('main')).toContainText('KLR-001');

	await menu(page, 'Transaksi');
	await page.getByRole('link', { name: 'Rincian BA-002' }).click();
	await expect(page.getByTestId('total')).toHaveText('Total Rp2.000,00');
});

test('layar periode memilih semester terakhir yang sudah berakhir', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2027-02-10T05:00:00Z'));
	await masuk(page, 'pengelola@contoh.test');
	await menu(page, 'Periode');

	await expect(page.getByLabel('Tahun')).toHaveValue('2026');
	await expect(page.getByLabel('Semester', { exact: true })).toHaveValue('2');
});

test('tutup semester butuh opname sah, lalu transaksi di dalamnya ditolak', async ({ page }) => {
	await masuk(page);
	await beli(page, 'BELI-001', '2026-03-01', '10', '1000');

	await gantiAkun(page, 'pengelola@contoh.test');
	await aturPeriode(page, 'Dinas Contoh A');
	await expect(page.getByRole('alert').filter({ hasText: 'belum disahkan' })).toBeVisible();

	await gantiAkun(page, 'pengguna@contoh.test');
	await opname(page, '10', 'BA-001');

	await gantiAkun(page, 'pengelola@contoh.test');
	await aturPeriode(page, 'Dinas Contoh A');
	const periode = page.getByRole('row').filter({ hasText: 'Dinas Contoh A' });
	await expect(periode).toContainText('Tertutup');

	await gantiAkun(page, 'pengguna@contoh.test');
	await catat(page, 'Pembelian', 'BELI-002', '2026-05-01', '1', '1000');
	await expect(page.getByRole('alert').filter({ hasText: 'sudah ditutup' })).toBeVisible();
	await expect(page.getByRole('heading', { level: 1, name: 'Transaksi baru' })).toBeVisible();

	await gantiAkun(page, 'pengelola@contoh.test');
	await menu(page, 'Periode');
	await page.getByRole('button', { name: /Buka kembali/ }).click();
	const dialog = page.getByRole('dialog', { name: 'Buka kembali semester' });
	await dialog.getByRole('button', { name: 'Ya, buka' }).click();
	await expect(dialog.getByText('Wajib diisi')).toBeVisible();
	await dialog.getByLabel('Alasan').fill('Ada dokumen tertinggal');
	await dialog.getByRole('button', { name: 'Ya, buka' }).click();
	await expect(periode).toContainText('Terbuka');
});

test('laporan persediaan menampilkan total yang seimbang, kepala, dan tanda tangan', async ({
	page
}) => {
	await masuk(page);
	await beli(page, 'BELI-001', '2026-03-01', '12', '8333,33');
	await catat(page, 'Penyaluran', 'KLR-001', '2026-04-01', '5');
	await tercatat(page, 'KLR-001');

	await bukaLaporan(page, 'Laporan Persediaan Mutasi Tambah dan Kurang');
	const mutasi = page.getByRole('table', { name: 'Laporan Persediaan Mutasi Tambah dan Kurang' });
	// `allTextContents` tidak menunggu, jadi tunggu laporannya tampil dulu.
	await expect(mutasi).toBeVisible();
	// Kolom: kode, nama, saldo awal, tambah, kurang, saldo akhir.
	const [, , awal, tambah, kurang, akhir] = (
		await mutasi.locator('tfoot tr > *').allTextContents()
	).map(sen);
	expect(tambah).toBeGreaterThan(0);
	expect(kurang).toBeGreaterThan(0);
	expect(awal + tambah).toBe(kurang + akhir);

	await bukaLaporan(page, 'Rekapitulasi Persediaan per Unit Kerja');
	const rekap = page.getByRole('table', { name: 'Rekapitulasi Persediaan per Unit Kerja' });
	for (const tingkat of ['Urusan', 'Bidang']) {
		await page.getByLabel('Tingkat rekap').selectOption({ label: tingkat });
		await expect(page.getByRole('article')).toContainText('MENURUT JENIS');
		await expect(rekap.getByRole('columnheader', { name: `Nama ${tingkat}` })).toBeVisible();
		const jumlah = await rekap.locator('tfoot tr > *').allTextContents();
		expect(sen(jumlah.at(-1)!)).toBe(akhir);
	}

	await page.getByLabel('Tingkat rekap').selectOption({ label: 'Semua tingkat (berjenjang)' });
	await expect(rekap.locator('tbody tr[data-tingkat="0"]').first()).toBeVisible();
	await expect(rekap.locator('tbody tr[data-tingkat="3"]').first()).toBeVisible();
	// Hasil cari tetap menampilkan induknya.
	await page.getByLabel('Cari di laporan').fill('UPT Contoh A');
	await expect(rekap.locator('tbody tr:visible td:first-child')).toHaveText([
		'1',
		'1.1',
		'1.1.1',
		'1.1.1.2'
	]);
	const semua = await rekap.locator('tfoot tr > *').allTextContents();
	expect(sen(semua.at(-1)!)).toBe(akhir);

	await bukaLaporan(page, 'Laporan Persediaan');
	const tabel = page.getByRole('table', { name: 'Laporan Persediaan', exact: true });
	await expect(tabel).toBeVisible();
	// Nilai persediaan akhir sama dengan saldo akhir pada laporan mutasi.
	const total = await tabel.locator('tfoot tr > *').allTextContents();
	expect(sen(total[6])).toBe(akhir);

	await expect(page.getByRole('article')).toContainText('SEMESTER I');
	await expect(page.getByRole('main')).toContainText('Pengguna Barang');
	await expect(page.getByRole('main')).toContainText('Pejabat Contoh 2');

	for (const [pilihan, akhiran] of [
		['Excel (.xlsx)', 'xlsx'],
		['PDF (.pdf)', 'pdf']
	]) {
		await page.getByRole('button', { name: 'Ekspor' }).click();
		const unduhan = page.waitForEvent('download');
		await page.getByRole('button', { name: pilihan }).click();
		expect((await unduhan).suggestedFilename()).toBe(
			`persediaan-2026-01-01-2026-06-30.${akhiran}`
		);
	}

	await page.emulateMedia({ media: 'print' });
	await expect(page.getByRole('navigation', { name: 'Menu utama' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'Cetak' })).toBeHidden();
	await expect(tabel).toBeVisible();
});

test('kartu barang menampilkan harga beli tiap lapisan', async ({ page }) => {
	await masuk(page);
	await beli(page, 'BELI-001', '2026-03-01', '10', '52.000');
	await beli(page, 'BELI-002', '2026-03-02', '10', '55.000');
	await catat(page, 'Penyaluran', 'KLR-001', '2026-04-01', '12');
	await tercatat(page, 'KLR-001');

	await bukaLaporan(page, 'Kartu Barang Persediaan');
	await page.getByLabel('Barang', { exact: true }).selectOption({ label: 'Pulpen' });

	const keluar = page
		.getByRole('table', { name: 'Kartu Barang Persediaan' })
		.getByRole('row')
		.filter({ hasText: '01/04/2026' });
	await expect(keluar).toHaveCount(2);
	await expect(keluar.nth(0)).toContainText('52.000,00');
	await expect(keluar.nth(0)).toContainText('520.000,00');
	await expect(keluar.nth(1)).toContainText('55.000,00');
	await expect(keluar.nth(1)).toContainText('110.000,00');
});

test('admin tidak bisa membuka laporan dan pimpinan tidak bisa membuat opname', async ({ page }) => {
	await masuk(page, 'pimpinan@contoh.test');
	await menu(page, 'Stock opname');
	await judul(page, 'Stock opname');
	await expect(page.getByRole('button', { name: 'Buat opname' })).toHaveCount(0);

	await gantiAkun(page, 'admin@contoh.test');
	await page.goto('/laporan/persediaan');
	await judul(page, 'Akses ditolak');
});

test('opname sah yang dibatalkan membatalkan koreksinya, dan opname baru bisa dibuat', async ({
	page
}) => {
	await masuk(page);
	await beli(page, 'BELI-001', '2026-03-01', '10', '1000');
	await opname(page, '8', 'BA-001');

	await page.getByRole('button', { name: 'Batalkan opname' }).click();
	const dialog = page.getByRole('dialog', { name: 'Batalkan opname' });
	await dialog.getByRole('button', { name: 'Ya, batalkan' }).click();
	await expect(dialog.getByText('Wajib diisi')).toBeVisible();
	await dialog.getByLabel('Alasan').fill('Salah hitung');
	await dialog.getByRole('button', { name: 'Ya, batalkan' }).click();
	await expect(dialog).toBeHidden();

	const utama = page.getByRole('main');
	await expect(utama).toContainText('Dibatalkan');
	await expect(utama).toContainText('Salah hitung');
	await expect(page.getByRole('button', { name: 'Batalkan opname' })).toHaveCount(0);

	await menu(page, 'Transaksi');
	await page.getByRole('link', { name: 'Rincian BA-001' }).click();
	await expect(utama).toContainText('Dibatalkan');

	await opname(page, '10', 'BA-002');
	await menu(page, 'Stock opname');
	await expect(page.getByRole('row').filter({ hasText: 'BA-001' })).toContainText('Dibatalkan');
	await expect(page.getByRole('row').filter({ hasText: 'BA-002' })).toContainText('Disahkan');
});

test('barang yang sudah bertransaksi tidak bisa diubah pengurus unit', async ({ page }) => {
	await masuk(page);
	await beli(page, 'BELI-001', '2026-03-01', '10', '1000');
	await menu(page, 'Barang');

	await expect(page.getByRole('button', { name: 'Ubah Map folder plastik' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Ubah Pulpen' })).toHaveCount(0);
	await expect(page.getByRole('main')).toContainText('hanya bisa diubah pengelola barang');
});

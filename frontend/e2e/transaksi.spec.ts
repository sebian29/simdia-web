import { expect, test, type Page } from '@playwright/test';

async function masuk(page: Page, email = 'pengguna@contoh.test') {
	await page.goto('/masuk');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill('Contoh-sandi-123');
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page.getByRole('heading', { name: 'Beranda' })).toBeVisible();
}

/** Lewat menu dan tautan, supaya data tiruan di halaman yang sama tetap dipakai. */
async function bukaBaru(page: Page, jenis: string) {
	await page
		.getByRole('navigation', { name: 'Menu utama' })
		.getByRole('link', { name: 'Transaksi' })
		.click();
	await page.getByRole('link', { name: 'Transaksi baru' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Transaksi baru' })).toBeVisible();
	await page.getByLabel('Jenis transaksi').selectOption({ label: jenis });
}

const baris = (page: Page, nomor = 1) => page.getByRole('group', { name: `Baris ${nomor}` });

async function isiBaris(
	page: Page,
	{ nomor = 1, barang = 'Pulpen', satuan = 'pcs', qty = '1', harga = '' } = {}
) {
	const grup = baris(page, nomor);
	await grup.getByRole('combobox', { name: 'Barang' }).fill(barang);
	await grup.getByRole('option', { name: barang, exact: true }).click();
	await grup.getByLabel('Satuan', { exact: true }).selectOption(satuan);
	await grup.getByLabel('Jumlah', { exact: true }).fill(qty);
	if (harga) await grup.getByLabel('Harga satuan').fill(harga);
}

const simpan = (page: Page) => page.getByRole('button', { name: 'Simpan' }).click();

const judul = (page: Page, nomor: string) =>
	expect(page.getByRole('heading', { level: 1, name: `Transaksi ${nomor}` })).toBeVisible();

async function beli(page: Page, nomor: string, qty: string, harga: string) {
	await bukaBaru(page, 'Pembelian');
	await page.getByLabel('Nomor dokumen').fill(nomor);
	await isiBaris(page, { qty, harga });
	await simpan(page);
	await judul(page, nomor);
}

async function isiKeluar(page: Page, nomor: string, qty: string) {
	await bukaBaru(page, 'Penyaluran');
	await page.getByLabel('Nomor dokumen').fill(nomor);
	await page.getByLabel('Penerima').fill('Bidang Umum');
	await isiBaris(page, { qty });
}

test('biaya perolehan masuk ke nilai, lalu keluar memakai harga per pcs', async ({ page }) => {
	await masuk(page);
	await bukaBaru(page, 'Pembelian');
	await page.getByLabel('Nomor dokumen').fill('BELI-001');
	await isiBaris(page, { satuan: 'box', qty: '1', harga: '90000' });
	await page.getByLabel('Ongkos kirim').fill('7000');
	await page.getByLabel('Biaya admin').fill('1000');
	await page.getByLabel('Pajak').fill('2000');

	await expect(page.getByTestId('total')).toHaveText('Total Rp100.000,00');
	await expect(baris(page)).toContainText('= 12 pcs');
	await expect(baris(page)).toContainText('≈ Rp8.333,33 per pcs');

	await simpan(page);
	await judul(page, 'BELI-001');
	await expect(page.getByTestId('total')).toHaveText('Total Rp100.000,00');
	await expect(page.getByRole('main')).toContainText('≈ Rp8.333,33 per pcs');

	await isiKeluar(page, 'KLR-001', '1');
	await simpan(page);
	await judul(page, 'KLR-001');
	await expect(page.getByTestId('total')).toHaveText('Total Rp8.333,33');
});

test('keluar melebihi stok menyebut jumlah tersedia', async ({ page }) => {
	await masuk(page);
	await beli(page, 'BELI-001', '12', '1000');

	await isiKeluar(page, 'KLR-001', '20');
	await simpan(page);

	await expect(page.getByRole('alert').filter({ hasText: 'Tersedia 12 pcs' })).toBeVisible();
	await expect(baris(page).getByLabel('Jumlah', { exact: true })).toHaveAttribute(
		'aria-invalid',
		'true'
	);
});

test('detail pengeluaran menampilkan alokasi per dokumen pembelian; pembelian terpakai tidak bisa dibatalkan', async ({
	page
}) => {
	await masuk(page);
	await beli(page, 'BELI-001', '10', '52.000');
	await beli(page, 'BELI-002', '10', '55.000');
	await isiKeluar(page, 'KLR-001', '12');
	await simpan(page);
	await judul(page, 'KLR-001');

	const alokasi = page.getByRole('table', { name: /Alokasi harga beli/ });
	await expect(alokasi.getByRole('row').filter({ hasText: 'BELI-001' })).toContainText(
		'Rp520.000,00'
	);
	await expect(alokasi.getByRole('row').filter({ hasText: 'BELI-002' })).toContainText(
		'Rp110.000,00'
	);
	await expect(page.getByTestId('total')).toHaveText('Total Rp630.000,00');

	await page
		.getByRole('navigation', { name: 'Menu utama' })
		.getByRole('link', { name: 'Transaksi' })
		.click();
	await page.getByRole('link', { name: 'Rincian BELI-001' }).click();
	await page.getByRole('button', { name: 'Batalkan transaksi' }).click();
	const dialog = page.getByRole('dialog', { name: 'Batalkan transaksi' });
	await dialog.getByLabel('Alasan').fill('Salah catat');
	await dialog.getByRole('button', { name: 'Ya, batalkan' }).click();

	await expect(dialog.getByRole('alert')).toContainText('KLR-001');
	await dialog.getByRole('button', { name: 'Tutup' }).click();
	await expect(page.getByRole('definition').filter({ hasText: 'Aktif' })).toBeVisible();

	// Pengeluarannya sendiri boleh dibatalkan.
	await page
		.getByRole('navigation', { name: 'Menu utama' })
		.getByRole('link', { name: 'Transaksi' })
		.click();
	await page.getByRole('link', { name: 'Rincian KLR-001' }).click();
	await page.getByRole('button', { name: 'Batalkan transaksi' }).click();
	await dialog.getByLabel('Alasan').fill('Salah catat');
	await dialog.getByRole('button', { name: 'Ya, batalkan' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('definition').filter({ hasText: 'Dibatalkan' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Batalkan transaksi' })).toHaveCount(0);
});

test('isian mengikuti jenis; koreksi tambah memakai harga penyaluran asal', async ({ page }) => {
	await masuk(page);
	await beli(page, 'BELI-001', '10', '52000');
	await isiKeluar(page, 'KLR-001', '5');
	await expect(baris(page).getByLabel('Harga satuan')).toHaveCount(0);
	await expect(page.getByLabel('Ongkos kirim')).toHaveCount(0);
	await simpan(page);
	await judul(page, 'KLR-001');

	await bukaBaru(page, 'Transfer antar unit');
	await expect(page.getByLabel('Penerima')).toHaveCount(0);
	await expect(page.getByLabel('Unit tujuan')).toBeVisible();
	await page.getByLabel('Nomor dokumen').fill('TRF-001');
	await isiBaris(page, { qty: '1' });
	await simpan(page);
	await expect(page.getByLabel('Unit tujuan')).toHaveAccessibleDescription('Pilih unit tujuan');

	await page.getByLabel('Jenis transaksi').selectOption({ label: 'Koreksi tambah' });
	await expect(page.getByLabel('Ongkos kirim')).toHaveCount(0);
	await page.getByLabel('Nomor dokumen').fill('KOR-001');
	await isiBaris(page, { qty: '2' });
	await expect(baris(page).getByLabel('Harga satuan')).toBeVisible();
	await baris(page).getByLabel('Penyaluran asal').selectOption({ index: 1 });
	await expect(baris(page).getByLabel('Harga satuan')).toHaveCount(0);
	await simpan(page);
	await judul(page, 'KOR-001');
	await expect(page.getByTestId('total')).toHaveText('Total Rp104.000,00');
});

test('pembagian biaya manual menampilkan sisa; klik ganda hanya mencatat sekali', async ({
	page
}) => {
	await masuk(page);
	await bukaBaru(page, 'Pembelian');
	await page.getByLabel('Nomor dokumen').fill('BELI-009');
	await isiBaris(page, { qty: '1', harga: '520000' });
	await page.getByRole('button', { name: 'Tambah baris' }).click();
	await isiBaris(page, {
		nomor: 2,
		barang: 'Map folder plastik',
		satuan: 'buah',
		harga: '180000'
	});
	await page.getByLabel('Ongkos kirim').fill('35.000');
	await expect(baris(page, 1)).toContainText('Biaya dibagi Rp26.000,00');
	await expect(baris(page, 2)).toContainText('Biaya dibagi Rp9.000,00');

	await page.getByLabel('Bagi biaya secara manual').check();
	await expect(baris(page, 1).getByLabel('Bagian biaya')).toHaveValue('26000,00');
	await baris(page, 1).getByLabel('Bagian biaya').fill('30000');
	await expect(page.getByTestId('sisa-biaya')).toHaveText('Sisa belum dibagi -Rp4.000,00');
	await simpan(page);
	await expect(page.getByText('Pembagian belum sama dengan total biaya')).toBeVisible();

	await baris(page, 2).getByLabel('Bagian biaya').fill('5000');
	await expect(page.getByTestId('sisa-biaya')).toHaveText('Sisa belum dibagi Rp0,00');
	await page.getByRole('button', { name: 'Simpan' }).dblclick();
	await judul(page, 'BELI-009');
	await expect(page.getByTestId('total')).toHaveText('Total Rp735.000,00');

	await page
		.getByRole('navigation', { name: 'Menu utama' })
		.getByRole('link', { name: 'Transaksi' })
		.click();
	await expect(page.getByRole('link', { name: 'Rincian BELI-009' })).toHaveCount(1);
});

test('tanpa hak mencatat tidak ada tombol maupun formulir', async ({ page }) => {
	await masuk(page, 'pimpinan@contoh.test');
	await page
		.getByRole('navigation', { name: 'Menu utama' })
		.getByRole('link', { name: 'Transaksi' })
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Transaksi' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Transaksi baru' })).toHaveCount(0);
});

test('pembagian manual menolak tanda yang berlawanan; isian berisi spasi dianggap nol', async ({
	page
}) => {
	await masuk(page);
	await bukaBaru(page, 'Pembelian');
	await page.getByLabel('Nomor dokumen').fill('BELI-010');
	await isiBaris(page, { qty: '1', harga: '520000' });
	await page.getByRole('button', { name: 'Tambah baris' }).click();
	await isiBaris(page, {
		nomor: 2,
		barang: 'Map folder plastik',
		satuan: 'buah',
		harga: '180000'
	});
	await page.getByLabel('Ongkos kirim').fill('35000');
	await page.getByLabel('Bagi biaya secara manual').check();
	const bagian = (nomor: number) => baris(page, nomor).getByLabel('Bagian biaya');

	await bagian(1).fill('40000');
	await bagian(2).fill('-5000');
	await simpan(page);
	await expect(bagian(2)).toHaveAttribute('aria-invalid', 'true');
	await expect(bagian(2)).toHaveAccessibleDescription(/nol atau lebih/);

	await bagian(1).fill('35000');
	await bagian(2).fill('   ');
	await simpan(page);
	await judul(page, 'BELI-010');
	await expect(page.getByTestId('total')).toHaveText('Total Rp735.000,00');
});

test('angka "0.500" ditolak sebagai ambigu, bukan dibaca 500', async ({ page }) => {
	await masuk(page);
	await bukaBaru(page, 'Pembelian');
	await page.getByLabel('Nomor dokumen').fill('BELI-011');
	await isiBaris(page, { qty: '0.500', harga: '0.250' });
	await page.getByLabel('Ongkos kirim').fill('0.750');
	await simpan(page);

	for (const isian of [
		baris(page).getByLabel('Jumlah', { exact: true }),
		baris(page).getByLabel('Harga satuan'),
		page.getByLabel('Ongkos kirim')
	]) {
		await expect(isian).toHaveAccessibleDescription(/ambigu/i);
	}
});

test('unit nonaktif tidak ditawarkan dan tanggal dibatasi sampai hari ini', async ({ page }) => {
	await masuk(page);
	await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('simdia.mock.v5')!);
		data.unit.find((u: { id: string }) => u.id === 'u-kuasa-a').aktif = false;
		localStorage.setItem('simdia.mock.v5', JSON.stringify(data));
	});
	await page.reload();
	await bukaBaru(page, 'Pembelian');

	await expect(page.getByLabel('Unit kerja').getByRole('option')).toHaveText([
		'00.01 Dinas Contoh A'
	]);
	const hariIni = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	await expect(page.getByLabel('Tanggal')).toHaveAttribute('max', hariIni);
});

test('form pengeluaran menampilkan sisa stok barang yang dipilih', async ({ page }) => {
	await masuk(page);
	await beli(page, 'BELI-001', '10', '5200');

	await isiKeluar(page, 'KLR-001', '3');
	const stok = baris(page).getByTestId('stok');
	await expect(stok).toContainText('Sisa stok 10 pcs');
	await expect(stok).toContainText('Setelah dikeluarkan 7 pcs');
	await expect(stok).toContainText('BELI-001');

	await baris(page).getByLabel('Jumlah', { exact: true }).fill('12');
	await expect(stok).toContainText('Melebihi sisa stok, kurang 2 pcs');

	// Memilih barang lain yang belum punya stok.
	const grup = baris(page);
	await grup.getByRole('combobox', { name: 'Barang' }).fill('Kertas');
	await grup.getByRole('option', { name: /Kertas/ }).click();
	await expect(baris(page).getByTestId('stok')).toContainText('Sisa stok 0 rim');
});

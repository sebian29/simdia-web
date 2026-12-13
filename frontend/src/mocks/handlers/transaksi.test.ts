import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import type { components } from '../../lib/api/schema.d.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
	// Tanggal transaksi dibatasi hari ini, jadi "hari ini" harus tetap. Hanya Date yang dipalsukan.
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T05:00:00Z') });
	db.reset();
	sebagai('p-pengguna');
});
afterEach(() => {
	server.resetHandlers();
	vi.useRealTimers();
});
afterAll(() => server.close());

type Skema = components['schemas'];
type Input = Skema['TransaksiInput'];
type Baris = Skema['TransaksiItemInput'];

function sebagai(id: string | null) {
	db.data.sesiPenggunaId = id;
}

const kirim = (body: Input, kunci: string = crypto.randomUUID()) =>
	ambil(api.POST('/api/transaksi', { params: { header: { 'Idempotency-Key': kunci } }, body }));

const isian = (jenis: Input['jenis'], nomorDokumen: string, ubahan: Partial<Input> = {}): Input => ({
	jenis,
	nomorDokumen,
	tanggal: '2026-03-01',
	unitId: 'u-dinas-a',
	item: [],
	biaya: [],
	...ubahan
});

const pulpen = (qty: string, ubahan: Partial<Baris> = {}): Baris => ({
	barangId: 'b-pulpen',
	satuan: 'pcs',
	qty,
	...ubahan
});

const beli = (nomor: string, qty: string, hargaSatuan: string, ubahan: Partial<Input> = {}) =>
	kirim(isian('PEMBELIAN', nomor, { item: [pulpen(qty, { hargaSatuan })], ...ubahan }));

const salur = (nomor: string, qty: string, ubahan: Partial<Input> = {}) =>
	kirim(isian('PENYALURAN', nomor, { penerima: 'Bidang Umum', item: [pulpen(qty)], ...ubahan }));

const koreksi = (nomor: string, baris: Baris, ubahan: Partial<Input> = {}) =>
	kirim(isian('KOREKSI_TAMBAH', nomor, { item: [baris], ...ubahan }));

const pindah = (nomor: string, qty: string, ubahan: Partial<Input> = {}) =>
	kirim(
		isian('TRANSFER', nomor, { unitTujuanId: 'u-dinas-b', item: [pulpen(qty)], ...ubahan })
	);

const batal = (id: string, alasan = 'Salah catat') =>
	ambil(
		api.POST('/api/transaksi/{id}/batalkan', { params: { path: { id } }, body: { alasan } })
	);

const satu = (id: string) =>
	ambil(api.GET('/api/transaksi/{id}', { params: { path: { id } } }));

const daftar = (query: { cari?: string } = {}) =>
	ambil(api.GET('/api/transaksi', { params: { query } }));

const belumAdaYangTersimpan = () => {
	expect(db.data.transaksi).toEqual([]);
	expect(db.data.audit).toEqual([]);
};

describe('hak dan cakupan', () => {
	test('tanpa sesi 401; baca saja tidak bisa mencatat atau membatalkan', async () => {
		const t = await beli('BL-1', '10', '1000');

		sebagai(null);
		await expect(daftar()).rejects.toMatchObject({ status: 401 });
		await expect(beli('BL-2', '1', '1000')).rejects.toMatchObject({ status: 401 });

		sebagai('p-pimpinan');
		await expect(daftar()).resolves.toMatchObject({ total: 1 });
		await expect(beli('BL-2', '1', '1000')).rejects.toMatchObject({ status: 403 });
		await expect(batal(t.id)).rejects.toMatchObject({ status: 403 });

		sebagai('p-admin');
		await expect(daftar()).rejects.toMatchObject({ status: 403 });
		expect(db.data.transaksi).toHaveLength(1);
	});

	test('di luar cakupan unit: tulis 403, baca 404, tidak muncul di daftar', async () => {
		const t = await beli('BL-1', '10', '1000');

		sebagai('p-pembantu');
		await expect(beli('BL-2', '1', '1000')).rejects.toMatchObject({ status: 403 });
		await expect(satu(t.id)).rejects.toMatchObject({ status: 404 });
		await expect(batal(t.id)).rejects.toMatchObject({ status: 403 });
		await expect(daftar()).resolves.toMatchObject({ total: 0 });
		await expect(batal('tidak-ada')).rejects.toMatchObject({ status: 404 });
		expect(db.data.transaksi).toHaveLength(1);
	});

	test('unit induk mencakup turunannya', async () => {
		const t = await beli('BL-1', '10', '1000', { unitId: 'u-kuasa-a' });

		await expect(satu(t.id)).resolves.toMatchObject({ nomorDokumen: 'BL-1' });
		await expect(daftar({ cari: 'bl-1' })).resolves.toMatchObject({ total: 1 });
		await expect(daftar({ cari: 'pulpen' })).resolves.toMatchObject({ total: 1 });
		await expect(daftar({ cari: 'zzz' })).resolves.toMatchObject({ total: 0 });
	});
});

describe('nilai', () => {
	test('satuan konversi dan biaya perolehan, lalu keluar per pcs', async () => {
		const masuk = await kirim(
			isian('PEMBELIAN', 'BL-1', {
				item: [pulpen('1', { satuan: 'box', hargaSatuan: '90000' })],
				biaya: [
					{ jenis: 'ONGKOS_KIRIM', nilai: '7000' },
					{ jenis: 'ADMIN', nilai: '1000' },
					{ jenis: 'PAJAK', nilai: '2000' }
				]
			})
		);

		expect(masuk).toMatchObject({ status: 'AKTIF', alasanBatal: null, total: '100000.00' });
		expect(masuk.biaya[0]).toEqual({ jenis: 'ONGKOS_KIRIM', nilai: '7000.00' });
		expect(masuk.item[0]).toMatchObject({
			barangNama: 'Pulpen',
			satuanDasar: 'pcs',
			satuan: 'box',
			faktor: '12.00',
			qty: '1.00',
			qtyDasar: '12.00',
			hargaSatuan: '90000.00',
			nilaiHarga: '90000.00',
			biayaDibagi: '10000.00',
			nilai: '100000.00',
			alokasi: []
		});

		const keluar = await salur('KL-1', '1', { tanggal: '2026-03-02' });

		expect(keluar.total).toBe('8333.33');
		expect(keluar.item[0]).toMatchObject({
			nilai: '8333.33',
			nilaiHarga: '8333.33',
			biayaDibagi: '0.00',
			alokasi: [
				{ lapisanDokumen: 'BL-1', tanggalBeli: '2026-03-01', qtyDasar: '1.00', nilai: '8333.33' }
			]
		});
	});

	test('faktor disalin ke baris; perubahan master tidak mengubah riwayat', async () => {
		const masuk = await beli('BL-1', '1', '90000', {
			item: [pulpen('1', { satuan: 'box', hargaSatuan: '90000' })]
		});
		db.data.barang.find((b) => b.id === 'b-pulpen')!.satuan[0].faktor = '24.00';

		await salur('KL-1', '12');

		await expect(satu(masuk.id)).resolves.toMatchObject({
			item: [{ faktor: '12.00', qtyDasar: '12.00' }]
		});
	});

	test('biaya dibagi sebanding nilai, atau manual dengan jumlah tepat', async () => {
		const item = [
			pulpen('1', { hargaSatuan: '520000' }),
			{ barangId: 'b-map', satuan: 'buah', qty: '1', hargaSatuan: '180000' }
		];
		const biaya = [{ jenis: 'ONGKOS_KIRIM' as const, nilai: '35000' }];
		const otomatis = await kirim(isian('PEMBELIAN', 'BL-1', { item, biaya }));
		expect(otomatis.item.map((i) => i.biayaDibagi)).toEqual(['26000.00', '9000.00']);

		const manual = (a: string, b: string) =>
			isian('PEMBELIAN', 'BL-2', {
				item: [
					{ ...item[0], biayaDibagi: a },
					{ ...item[1], biayaDibagi: b }
				],
				biaya
			});
		await expect(kirim(manual('1', '1'))).rejects.toMatchObject({
			status: 422,
			kode: 'BIAYA_TIDAK_SAMA'
		});
		await expect(
			kirim(isian('PEMBELIAN', 'BL-2', { item: [{ ...item[0], biayaDibagi: '35000' }, item[1]], biaya }))
		).rejects.toMatchObject({ status: 400, errors: { 'item[1].biayaDibagi': expect.any(String) } });
		// Jumlahnya tepat, tetapi satu bagian berlawanan tanda dengan totalnya.
		await expect(kirim(manual('40000', '-5000'))).rejects.toMatchObject({
			status: 400,
			errors: { 'item[1].biayaDibagi': expect.any(String) }
		});
		const hasil = await kirim(manual('35000', '0'));
		expect(hasil.item.map((i) => i.nilai)).toEqual(['555000.00', '180000.00']);
		expect(hasil.total).toBe('735000.00');
	});

	test('bagian manual bertanda sama dengan biaya bersih; bersih nol berarti semua nol', async () => {
		const manual = (biaya: Input['biaya'], a: string, b: string) =>
			isian('PEMBELIAN', 'BL-1', {
				item: [
					pulpen('1', { hargaSatuan: '1000', biayaDibagi: a }),
					pulpen('1', { hargaSatuan: '1000', biayaDibagi: b })
				],
				biaya
			});
		const potongan: Input['biaya'] = [{ jenis: 'POTONGAN', nilai: '100' }];
		const impas: Input['biaya'] = [
			{ jenis: 'ADMIN', nilai: '100' },
			{ jenis: 'POTONGAN', nilai: '100' }
		];
		const salah = (jalur: string) => ({ status: 400, errors: { [jalur]: expect.any(String) } });

		await expect(kirim(manual([], '1000', '-1000'))).rejects.toMatchObject(
			salah('item[0].biayaDibagi')
		);
		await expect(kirim(manual(impas, '-5', '5'))).rejects.toMatchObject(
			salah('item[0].biayaDibagi')
		);
		await expect(kirim(manual(potongan, '-150', '50'))).rejects.toMatchObject(
			salah('item[1].biayaDibagi')
		);
		belumAdaYangTersimpan();

		await expect(kirim(manual(potongan, '-100', '0'))).resolves.toMatchObject({
			total: '1900.00'
		});
		await expect(kirim(manual(impas, '0', '-0.00'))).resolves.toMatchObject({ total: '2000.00' });
	});

	test('potongan tidak boleh membuat nilai baris negatif', async () => {
		await expect(
			beli('BL-1', '1', '1000', { biaya: [{ jenis: 'POTONGAN', nilai: '1000.01' }] })
		).rejects.toMatchObject({ status: 400, errors: { biaya: expect.any(String) } });
		belumAdaYangTersimpan();

		const pas = await beli('BL-1', '1', '1000', {
			biaya: [{ jenis: 'POTONGAN', nilai: '1000' }]
		});
		expect(pas.total).toBe('0.00');
		expect(pas.item[0].biayaDibagi).toBe('-1000.00');
	});

	test('tanggal mundur menghitung ulang nilai keluar yang sudah tercatat', async () => {
		await beli('BL-1', '10', '52000', { tanggal: '2026-02-01' });
		const keluar = await salur('KL-1', '5');
		expect(keluar.total).toBe('260000.00');

		await beli('BL-0', '10', '40000', { tanggal: '2026-01-01' });

		await expect(satu(keluar.id)).resolves.toMatchObject({
			total: '200000.00',
			item: [{ alokasi: [{ lapisanDokumen: 'BL-0' }] }]
		});
	});
});

describe('stok', () => {
	test('keluar melebihi stok menyebut jumlah tersedia; tidak ada yang tersimpan', async () => {
		await beli('BL-1', '12', '1000');
		const audit = db.data.audit.length;

		await expect(salur('KL-1', '20')).rejects.toMatchObject({
			status: 409,
			kode: 'STOK_KURANG',
			message: expect.stringContaining('Tersedia 12 pcs'),
			errors: { 'item[0].qty': expect.any(String) }
		});

		expect(db.data.transaksi).toHaveLength(1);
		expect(db.data.audit).toHaveLength(audit);
	});

	test('pengeluaran bertanggal mundur yang mengurangi dokumen lain disebut nomornya', async () => {
		await beli('BL-1', '5', '1000', { tanggal: '2026-01-02' });
		await salur('KL-1', '5', { tanggal: '2026-01-03' });

		await expect(salur('KL-2', '1', { tanggal: '2026-01-02' })).rejects.toMatchObject({
			kode: 'STOK_KURANG',
			message: expect.stringContaining('KL-1')
		});
		expect(db.data.transaksi).toHaveLength(2);
	});

	test('baris barang yang sama dalam satu dokumen dihitung berurutan', async () => {
		await beli('BL-1', '10', '1000');

		await expect(
			salur('KL-1', '6', { item: [pulpen('6'), pulpen('6')] })
		).rejects.toMatchObject({
			message: expect.stringContaining('Tersedia 4 pcs'),
			errors: { 'item[1].qty': expect.any(String) }
		});
	});
});

describe('idempotensi', () => {
	test('kunci yang sama membalas transaksi pertama dan tidak mencatat lagi', async () => {
		const pertama = await beli('BL-1', '1', '1000');
		db.data.transaksi = [];
		db.data.audit = [];
		const badan = isian('PEMBELIAN', 'BL-2', { item: [pulpen('1', { hargaSatuan: '5' })] });

		const a = await kirim(badan, 'kunci-1');
		const b = await kirim({ ...badan, nomorDokumen: 'BL-LAIN' }, 'kunci-1');

		expect(b).toEqual(a);
		expect(a.id).not.toBe(pertama.id);
		expect(db.data.transaksi).toHaveLength(1);
		expect(db.data.audit).toHaveLength(1);
	});

	test('dua permintaan bersamaan dengan kunci yang sama hanya satu yang tercatat', async () => {
		const badan = isian('PEMBELIAN', 'BL-1', { item: [pulpen('1', { hargaSatuan: '5' })] });

		const [a, b] = await Promise.all([kirim(badan, 'ganda'), kirim(badan, 'ganda')]);

		expect(a.id).toBe(b.id);
		expect(db.data.transaksi).toHaveLength(1);
	});

	test('kunci berlaku per pengguna, dan permintaan gagal tidak memakainya', async () => {
		await expect(salur('KL-1', '1')).rejects.toMatchObject({ kode: 'STOK_KURANG' });
		const badan = isian('PEMBELIAN', 'BL-1', { item: [pulpen('1', { hargaSatuan: '5' })] });
		const a = await kirim({ ...badan, unitId: 'u-kuasa-a' }, 'k');

		sebagai('p-pembantu');
		const b = await kirim({ ...badan, unitId: 'u-kuasa-a' }, 'k');

		expect(b.id).not.toBe(a.id);
		expect(db.data.transaksi).toHaveLength(2);
	});

	test('tanpa kunci ditolak', async () => {
		await expect(
			kirim(isian('PEMBELIAN', 'BL-1', { item: [pulpen('1', { hargaSatuan: '5' })] }), '')
		).rejects.toMatchObject({ status: 400 });
		belumAdaYangTersimpan();
	});
});

describe('pembatalan', () => {
	test('pembelian yang stoknya dipakai ditolak dengan semua nomor pengeluaran terdampak', async () => {
		const masuk = await beli('BL-1', '10', '1000');
		await salur('KL-1', '4');
		await salur('KL-2', '4');
		await salur('KL-3', '2');
		const audit = db.data.audit.length;

		const galat = await batal(masuk.id).catch((e) => e);

		expect(galat).toMatchObject({ status: 409, kode: 'STOK_KURANG' });
		for (const nomor of ['KL-1', 'KL-2', 'KL-3']) expect(galat.message).toContain(nomor);
		await expect(satu(masuk.id)).resolves.toMatchObject({ status: 'AKTIF' });
		expect(db.data.audit).toHaveLength(audit);
	});

	test('pembelian terpakai boleh dibatalkan bila stok lain mencukupi; nilai dihitung ulang', async () => {
		const murah = await beli('BL-1', '10', '1000', { tanggal: '2026-01-01' });
		await beli('BL-2', '10', '3000', { tanggal: '2026-02-01' });
		const keluar = await salur('KL-1', '5');
		expect(keluar.total).toBe('5000.00');

		await expect(batal(murah.id)).resolves.toMatchObject({
			status: 'BATAL',
			alasanBatal: 'Salah catat',
			total: '10000.00'
		});
		await expect(satu(keluar.id)).resolves.toMatchObject({
			total: '15000.00',
			item: [{ alokasi: [{ lapisanDokumen: 'BL-2' }] }]
		});
		expect(db.data.audit.at(-1)).toMatchObject({
			aksi: 'TRANSAKSI_DIBATALKAN',
			objekId: murah.id,
			sebelum: { status: 'AKTIF' },
			sesudah: { status: 'BATAL', alasanBatal: 'Salah catat' }
		});
	});

	test('alasan wajib; yang sudah batal tidak bisa dibatalkan lagi', async () => {
		const t = await beli('BL-1', '1', '1000');
		await expect(batal(t.id, '  ')).rejects.toMatchObject({
			status: 400,
			errors: { alasan: 'Wajib diisi' }
		});
		await batal(t.id);
		await expect(batal(t.id)).rejects.toMatchObject({ status: 409, kode: 'SUDAH_BATAL' });
	});

	test('pembuatan tercatat di audit', async () => {
		const t = await beli('BL-1', '1', '1000');

		expect(db.data.audit).toMatchObject([
			{
				aksi: 'TRANSAKSI_DIBUAT',
				objek: 'transaksi',
				objekId: t.id,
				pelaku: 'pengguna@contoh.test',
				sesudah: { nomorDokumen: 'BL-1', total: '1000.00' }
			}
		]);
	});
});

describe('koreksi tambah', () => {
	test('dengan penyaluran asal memakai harga belinya dan mengabaikan harga isian', async () => {
		await beli('BL-1', '10', '52000', { tanggal: '2026-01-01' });
		const keluar = await salur('KL-1', '5', { tanggal: '2026-02-01' });
		await beli('BL-2', '10', '99000', { tanggal: '2026-02-15' });
		const asalItemId = keluar.item[0].id;

		const hasil = await koreksi('KR-1', pulpen('2', { asalItemId, hargaSatuan: '1' }));

		expect(hasil.total).toBe('104000.00');
		expect(hasil.item[0]).toMatchObject({ asalItemId, nilai: '104000.00', nilaiHarga: '104000.00' });
		expect(hasil.item[0]).not.toHaveProperty('hargaSatuan');
		await expect(koreksi('KR-2', pulpen('4', { asalItemId }))).rejects.toMatchObject({
			status: 422,
			kode: 'KOREKSI_MELEBIHI',
			errors: { 'item[0].qty': expect.any(String) }
		});
		await expect(koreksi('KR-2', pulpen('3', { asalItemId }))).resolves.toMatchObject({
			total: '156000.00'
		});
		// Penyaluran asal tidak bisa dibatalkan selama koreksinya aktif.
		await expect(batal(keluar.id)).rejects.toMatchObject({
			status: 422,
			kode: 'KOREKSI_MELEBIHI',
			message: expect.stringMatching(/KR-1.*KR-2/)
		});
	});

	test('asal harus baris penyaluran aktif untuk barang dan unit yang sama, tidak sesudahnya', async () => {
		const masuk = await beli('BL-1', '10', '1000', { tanggal: '2026-01-01' });
		const keluar = await salur('KL-1', '5', { tanggal: '2026-02-01' });
		const asalItemId = keluar.item[0].id;
		const salah = { status: 400, errors: { 'item[0].asalItemId': expect.any(String) } };

		await expect(koreksi('KR', pulpen('1', { asalItemId: 'x' }))).rejects.toMatchObject(salah);
		await expect(
			koreksi('KR', pulpen('1', { asalItemId: masuk.item[0].id }))
		).rejects.toMatchObject(salah);
		await expect(
			koreksi('KR', { barangId: 'b-map', satuan: 'buah', qty: '1', asalItemId })
		).rejects.toMatchObject(salah);
		await expect(
			koreksi('KR', pulpen('1', { asalItemId }), { unitId: 'u-kuasa-a' })
		).rejects.toMatchObject(salah);
		await expect(
			koreksi('KR', pulpen('1', { asalItemId }), { tanggal: '2026-01-15' })
		).rejects.toMatchObject(salah);
		await batal(keluar.id);
		await expect(koreksi('KR', pulpen('1', { asalItemId }))).rejects.toMatchObject(salah);
	});

	test('tanpa harga memakai penerimaan terakhir; pembatalannya mengikuti aturan yang sama', async () => {
		await expect(koreksi('KR-0', pulpen('1'))).rejects.toMatchObject({
			status: 422,
			kode: 'HARGA_TIDAK_ADA'
		});
		const lama = await beli('BL-1', '10', '1000', { tanggal: '2026-01-01' });
		const baru = await beli('BL-2', '10', '3000', { tanggal: '2026-02-01' });
		const k = await koreksi('KR-1', pulpen('2'));
		expect(k.total).toBe('6000.00');

		// Masih ada penerimaan lain: koreksi dihitung ulang.
		await batal(baru.id);
		await expect(satu(k.id)).resolves.toMatchObject({ total: '2000.00' });

		await expect(batal(lama.id)).rejects.toMatchObject({
			status: 422,
			kode: 'HARGA_TIDAK_ADA',
			message: expect.stringContaining('KR-1')
		});
	});

	test('koreksi tidak menerima biaya perolehan', async () => {
		await expect(
			koreksi('KR', pulpen('1', { hargaSatuan: '5' }), {
				biaya: [{ jenis: 'ADMIN', nilai: '1' }]
			})
		).rejects.toMatchObject({ status: 400, errors: { biaya: expect.any(String) } });
		await expect(koreksi('KR', pulpen('2', { hargaSatuan: '5' }))).resolves.toMatchObject({
			total: '10.00'
		});
	});
});

describe('transfer', () => {
	const jadikanPembantuDinasB = () => {
		const akun = db.data.pengguna.find((p) => p.id === 'p-pembantu')!;
		akun.peran = [{ kode: 'PENGURUS_PEMBANTU', unitId: 'u-dinas-b', unitNama: 'Dinas Contoh B' }];
		sebagai('p-pembantu');
	};

	test('cukup berhak di unit asal; harga beli ikut ke unit tujuan', async () => {
		await beli('BL-1', '10', '52000');
		const t = await pindah('TR-1', '4');
		expect(t).toMatchObject({ unitTujuanId: 'u-dinas-b', total: '208000.00' });

		jadikanPembantuDinasB();
		await expect(daftar()).resolves.toMatchObject({ total: 1, data: [{ id: t.id }] });
		await expect(satu(t.id)).resolves.toMatchObject({ nomorDokumen: 'TR-1' });
		await expect(batal(t.id)).rejects.toMatchObject({ status: 403 });

		const keluar = await salur('KL-B', '4', { unitId: 'u-dinas-b' });
		expect(keluar.item[0].alokasi).toEqual([
			{ lapisanDokumen: 'BL-1', tanggalBeli: '2026-03-01', qtyDasar: '4.00', nilai: '208000.00' }
		]);

		sebagai('p-pengguna');
		await expect(batal(t.id)).rejects.toMatchObject({
			status: 409,
			kode: 'STOK_KURANG',
			// KL-B berada di Dinas B, di luar cakupan pembatal.
			message: expect.stringContaining('dokumen di unit lain')
		});
	});

	test('tujuan wajib, aktif, dan bukan unit asal; asal di luar cakupan ditolak', async () => {
		await beli('BL-1', '10', '1000');
		const salah = { status: 400, errors: { unitTujuanId: expect.any(String) } };

		await expect(pindah('TR', '1', { unitTujuanId: undefined })).rejects.toMatchObject(salah);
		await expect(pindah('TR', '1', { unitTujuanId: 'u-dinas-a' })).rejects.toMatchObject(salah);
		await expect(pindah('TR', '1', { unitTujuanId: 'x' })).rejects.toMatchObject(salah);
		db.data.unit.find((u) => u.id === 'u-dinas-b')!.aktif = false;
		await expect(pindah('TR', '1')).rejects.toMatchObject(salah);
		// Induk tujuan nonaktif sama saja.
		await expect(pindah('TR', '1', { unitTujuanId: 'u-kuasa-b' })).rejects.toMatchObject(salah);

		sebagai('p-pembantu');
		await expect(pindah('TR', '1', { unitTujuanId: 'u-kuasa-a' })).rejects.toMatchObject({
			status: 403
		});
		expect(db.data.transaksi).toHaveLength(1);
	});
});

describe('unit asal dan tanggal', () => {
	const ditolak = (jalur: string) => ({ status: 400, errors: { [jalur]: expect.any(String) } });
	const unit = (id: string) => db.data.unit.find((u) => u.id === id)!;

	test('unit asal nonaktif, atau di bawah induk nonaktif, ditolak untuk semua jenis', async () => {
		await beli('BL-1', '10', '1000', { unitId: 'u-kuasa-a' });

		unit('u-kuasa-a').aktif = false;
		await expect(beli('BL-2', '1', '1000', { unitId: 'u-kuasa-a' })).rejects.toMatchObject(
			ditolak('unitId')
		);
		await expect(salur('KL-1', '1', { unitId: 'u-kuasa-a' })).rejects.toMatchObject(
			ditolak('unitId')
		);
		await expect(pindah('TR-1', '1', { unitId: 'u-kuasa-a' })).rejects.toMatchObject(
			ditolak('unitId')
		);

		// Peran di unit puncak tetap mencakup cabang di bawah induk nonaktif.
		db.data.pengguna.find((p) => p.id === 'p-pengguna')!.peran[0].unitId = 'u-pemda';
		unit('u-kuasa-a').aktif = true;
		unit('u-dinas-a').aktif = false;
		await expect(salur('KL-1', '1', { unitId: 'u-kuasa-a' })).rejects.toMatchObject(
			ditolak('unitId')
		);
		expect(db.data.transaksi).toHaveLength(1);
	});

	test('tanggal sesudah hari ini menurut Asia/Jakarta ditolak', async () => {
		// 01.00 tanggal 1 April di Jakarta, masih 31 Maret menurut UTC.
		vi.setSystemTime(new Date('2026-03-31T18:00:00Z'));

		await expect(beli('BL-2', '1', '1000', { tanggal: '2026-04-02' })).rejects.toMatchObject(
			ditolak('tanggal')
		);
		belumAdaYangTersimpan();
		await expect(beli('BL-1', '1', '1000', { tanggal: '2026-04-01' })).resolves.toMatchObject({
			tanggal: '2026-04-01'
		});
	});
});

describe('isian', () => {
	const tolak = async (badan: unknown, jalur: string) => {
		await expect(kirim(badan as Input)).rejects.toMatchObject({
			status: 400,
			errors: { [jalur]: expect.any(String) }
		});
	};
	const masuk = (ubahan: object = {}, baris: object = {}) => ({
		...isian('PEMBELIAN', 'BL-1'),
		item: [{ ...pulpen('1', { hargaSatuan: '5' }), ...baris }],
		...ubahan
	});

	test('isian salah ditolak per jalurnya dan tidak ada yang tersimpan', async () => {
		await tolak(masuk({ jenis: 'LAIN' }), 'jenis');
		await tolak(masuk({ tanggal: '2026-02-30' }), 'tanggal');
		await tolak(masuk({ tanggal: '1-3-2026' }), 'tanggal');
		await tolak(masuk({ nomorDokumen: ' ' }), 'nomorDokumen');
		await tolak(masuk({ unitId: 'x' }), 'unitId');
		await tolak(masuk({ item: [] }), 'item');
		await tolak(masuk({}, { barangId: 'x' }), 'item[0].barangId');
		for (const qty of ['0', '-1', '1.234', 'satu', 5, '9999999999999']) {
			await tolak(masuk({}, { qty }), 'item[0].qty');
		}
		for (const hargaSatuan of [undefined, '-1', '1,5', '9999999999999999']) {
			await tolak(masuk({}, { hargaSatuan }), 'item[0].hargaSatuan');
		}
		// Hasil kali di luar bilangan bulat aman.
		await tolak(masuk({}, { qty: '999999999999', hargaSatuan: '9999999999' }), 'item[0].hargaSatuan');
		// Muat di bilangan bulat aman tetapi tidak di NUMERIC(14,2).
		db.data.barang.find((b) => b.id === 'b-pulpen')!.satuan[0].faktor = '144.00';
		await tolak(masuk({}, { satuan: 'box', qty: '999999999999', hargaSatuan: '0' }), 'item[0].qty');
		await tolak(masuk({ biaya: [{ jenis: 'LAIN', nilai: '1' }] }), 'biaya[0].jenis');
		await tolak(masuk({ biaya: [{ jenis: 'ADMIN', nilai: '-1' }] }), 'biaya[0].nilai');
		await tolak(
			{ ...masuk({ biaya: [{ jenis: 'ADMIN', nilai: '1' }] }, {}), jenis: 'PENYALURAN', penerima: 'x' },
			'biaya'
		);
		await tolak({ ...masuk(), jenis: 'PENYALURAN' }, 'penerima');
		belumAdaYangTersimpan();
	});

	test('satuan yang tidak terdaftar 422', async () => {
		await expect(kirim(masuk({}, { satuan: 'lusin' }) as Input)).rejects.toMatchObject({
			status: 422,
			kode: 'SATUAN_TIDAK_DIKENAL',
			errors: { 'item[0].satuan': expect.any(String) }
		});
		belumAdaYangTersimpan();
	});

	test('jumlah yang tidak pas dalam satuan dasar ditolak, bukan dibulatkan', async () => {
		db.data.barang.find((b) => b.id === 'b-pulpen')!.satuan = [{ satuan: 'pak', faktor: '2.50' }];

		await tolak(masuk({}, { satuan: 'pak', qty: '0.33' }), 'item[0].qty');
		await expect(
			kirim(masuk({}, { satuan: 'pak', qty: '0.50' }) as Input)
		).resolves.toMatchObject({ item: [{ qtyDasar: '1.25' }] });
	});

	test('harga pada jenis keluar diabaikan; tujuan penyaluran boleh berupa unit', async () => {
		await beli('BL-1', '10', '1000');

		const k = await salur('KL-1', '1', {
			penerima: undefined,
			unitTujuanId: 'u-kuasa-a',
			item: [pulpen('1', { hargaSatuan: '999' })]
		});

		expect(k).toMatchObject({ unitTujuanId: 'u-kuasa-a', total: '1000.00' });
		expect(k).not.toHaveProperty('penerima');
		expect(k.item[0]).not.toHaveProperty('hargaSatuan');
	});
});

describe('pesan galat tidak menyebut dokumen di luar cakupan', () => {
	const diB = { unitId: 'u-dinas-b' };

	/** `p-pembantu` dipindah ke Dinas B: cakupannya tidak beririsan dengan `p-pengguna`. */
	async function diUnitLain(aksi: () => Promise<unknown>) {
		db.data.pengguna.find((p) => p.id === 'p-pembantu')!.peran[0].unitId = 'u-dinas-b';
		sebagai('p-pembantu');
		await aksi();
		sebagai('p-pengguna');
	}

	const galatDari = (aksi: Promise<unknown>) =>
		aksi.then(
			() => {
				throw new Error('seharusnya ditolak');
			},
			(galat) => galat as { status: number; kode: string; message: string }
		);

	test('batal: stok menjadi minus di unit lain', async () => {
		const pembelian = await beli('BL-1', '10', '1000');
		await pindah('TF-1', '4');
		await diUnitLain(() => salur('RAHASIA-1', '3', { ...diB, tanggal: '2026-03-02' }));

		const galat = await galatDari(batal(pembelian.id));

		expect(galat).toMatchObject({ status: 409, kode: 'STOK_KURANG' });
		expect(galat.message).toContain('TF-1');
		expect(galat.message).toContain('dokumen di unit lain (Pulpen: stok menjadi minus)');
		expect(galat.message).not.toContain('RAHASIA');
	});

	test('batal: koreksi di unit lain kehilangan asal atau harganya', async () => {
		await beli('BL-1', '10', '1000');
		const transfer = await pindah('TF-1', '4');
		await diUnitLain(async () => {
			const asal = await salur('RAHASIA-1', '1', { ...diB, tanggal: '2026-03-02' });
			await koreksi('RAHASIA-2', pulpen('1', { asalItemId: asal.item[0].id }), {
				...diB,
				tanggal: '2026-03-03'
			});
			await koreksi('RAHASIA-3', pulpen('2'), { ...diB, tanggal: '2026-03-04' });
		});

		const galat = await galatDari(batal(transfer.id));

		expect(galat.message).toContain('koreksi tambah kehilangan penyaluran asalnya');
		expect(galat.message).toContain('koreksi tambah kehilangan sumber harganya');
		expect(galat.message).not.toMatch(/RAHASIA|2026-/);
	});

	test('catat: tanggal mundur yang membuat dokumen tak terlihat minus, tanpa nomor dan angka', async () => {
		// Boleh mencatat di Dinas B, tetapi tidak membaca transaksinya.
		db.data.peran.push({ id: 'r-catat', kode: 'CATAT', nama: 'Pencatat', hak: ['transaksi:buat'] });
		await diUnitLain(async () => {
			await beli('BL-B', '5', '1000', diB);
			await salur('RAHASIA-1', '5', { ...diB, tanggal: '2026-03-10' });
		});
		db.data.pengguna
			.find((p) => p.id === 'p-pengguna')!
			.peran.push({ kode: 'CATAT', unitId: 'u-dinas-b', unitNama: 'Dinas Contoh B' });

		const galat = await galatDari(salur('KL-B', '1', { ...diB, tanggal: '2026-03-05' }));

		expect(galat.message).toBe('Stok Pulpen akan minus pada dokumen di unit lain.');
	});
});

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';
import {
	batal,
	beli,
	buatOpname,
	hitungFisik,
	isian,
	kirim,
	opnameSah,
	pindah,
	pulpen,
	sahkan,
	salur,
	sebagai
} from '../uji.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T05:00:00Z') });
	db.reset();
	sebagai('p-pengguna');
});
afterEach(() => {
	server.resetHandlers();
	vi.useRealTimers();
});
afterAll(() => server.close());

const daftar = () => ambil(api.GET('/api/opname', { params: { query: {} } }));
const satu = (id: string) => ambil(api.GET('/api/opname/{id}', { params: { path: { id } } }));
const buku = (opname: { item: { barangId: string; qtyBuku: string }[] }) =>
	Object.fromEntries(opname.item.map((i) => [i.barangId, i.qtyBuku]));
const jenisTercatat = () => db.data.transaksi.map((t) => t.jenis);

describe('hak dan cakupan', () => {
	test('baca saja tidak bisa membuat; di luar cakupan 403 saat menulis dan 404 saat membaca', async () => {
		const opname = await buatOpname();

		sebagai(null);
		await expect(daftar()).rejects.toMatchObject({ status: 401 });

		sebagai('p-pimpinan');
		await expect(satu(opname.id)).resolves.toMatchObject({ status: 'DRAF' });
		await expect(buatOpname({ semester: 2, tanggal: '2026-07-01' })).rejects.toMatchObject({
			status: 403
		});
		await expect(sahkan(opname.id)).rejects.toMatchObject({ status: 403 });

		sebagai('p-pembantu');
		await expect(satu(opname.id)).rejects.toMatchObject({ status: 404 });
		await expect(daftar()).resolves.toMatchObject({ total: 0 });
		await expect(buatOpname()).rejects.toMatchObject({ status: 403 });
		await expect(hitungFisik(opname.id, {})).rejects.toMatchObject({ status: 403 });
		await expect(sahkan(opname.id)).rejects.toMatchObject({ status: 403 });

		sebagai('p-admin');
		await expect(daftar()).rejects.toMatchObject({ status: 403 });
	});
});

describe('membuat', () => {
	test('tanggal harus di dalam semesternya dan tidak di masa depan', async () => {
		await expect(buatOpname({ tanggal: '2026-07-01' })).rejects.toMatchObject({
			status: 400,
			errors: { tanggal: expect.any(String) }
		});
		await expect(buatOpname({ semester: 2, tanggal: '2026-12-31' })).rejects.toMatchObject({
			status: 400,
			errors: { tanggal: expect.any(String) }
		});
		await expect(buatOpname({ semester: 3 as 1 })).rejects.toMatchObject({
			status: 400,
			errors: { semester: expect.any(String) }
		});
		expect(db.data.opname).toEqual([]);
	});

	test('stok buku per tanggal opname, termasuk yang sudah habis dan yang datang lewat transfer', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await salur('KL-1', '2026-03-02', '4');
		await kirim(
			isian('PEMBELIAN', 'BL-2', {
				tanggal: '2026-03-03',
				item: [{ barangId: 'b-map', satuan: 'buah', qty: '2', hargaSatuan: '500' }]
			})
		);
		await kirim(
			isian('PENYALURAN', 'KL-2', {
				tanggal: '2026-03-04',
				penerima: 'Umum',
				item: [{ barangId: 'b-map', satuan: 'buah', qty: '2' }]
			})
		);
		await beli('BL-3', '2026-07-05', '100', '1000');

		const opname = await buatOpname();

		expect(opname).toMatchObject({ status: 'DRAF', nomorBa: null, tanggal: '2026-06-30' });
		expect(buku(opname)).toEqual({ 'b-map': '0.00', 'b-pulpen': '6.00' });
		expect(opname.item.every((i) => i.qtyFisik === null)).toBe(true);
		expect(opname.item[1]).toMatchObject({ barangNama: 'Pulpen', satuanDasar: 'pcs' });

		await pindah('TF-1', '2026-03-05', '2');
		db.data.pengguna.find((p) => p.id === 'p-pengguna')!.peran[0].unitId = 'u-pemda';
		const tujuan = await buatOpname({ unitId: 'u-dinas-b' });
		expect(buku(tujuan)).toEqual({ 'b-pulpen': '2.00' });
	});

	test('opname baru menggantikan draf unit dan semester yang sama, opname sah tetap ada', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const sah = await opnameSah();
		const draf = await buatOpname();
		const semesterLain = await buatOpname({ semester: 2, tanggal: '2026-07-01' });

		const pengganti = await buatOpname({ tanggal: '2026-05-01' });

		expect(db.data.opname.map((o) => o.id)).toEqual([sah.id, semesterLain.id, pengganti.id]);
		await expect(satu(draf.id)).rejects.toMatchObject({ status: 404 });
		expect(db.data.audit.filter((a) => a.aksi === 'OPNAME_DIGANTI')).toMatchObject([
			{ objekId: draf.id }
		]);
	});
});

describe('hitung fisik', () => {
	test('menyimpan sebagian, menolak barang di luar daftar dan angka tidak sah', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const opname = await buatOpname();

		await expect(hitungFisik(opname.id, { 'b-pulpen': '8' })).resolves.toMatchObject({
			item: [{ qtyFisik: '8.00' }]
		});
		await expect(hitungFisik(opname.id, { 'b-pulpen': '0' })).resolves.toMatchObject({
			item: [{ qtyFisik: '0.00' }]
		});
		await expect(hitungFisik(opname.id, { 'b-pulpen': null })).resolves.toMatchObject({
			item: [{ qtyFisik: null }]
		});
		await expect(hitungFisik(opname.id, { 'b-pulpen': '-1' })).rejects.toMatchObject({
			status: 400
		});
		await expect(hitungFisik(opname.id, { 'b-map': '1' })).rejects.toMatchObject({ status: 400 });
	});

	test('menyimpan hitungan memperbarui stok buku', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const opname = await buatOpname();
		await salur('KL-1', '2026-03-02', '3');

		await expect(hitungFisik(opname.id, { 'b-pulpen': '7' })).resolves.toMatchObject({
			item: [{ qtyBuku: '7.00', qtyFisik: '7.00' }]
		});
	});
});

describe('mengesahkan', () => {
	test('selisih menjadi koreksi bertanggal opname', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await kirim(
			isian('PEMBELIAN', 'BL-2', {
				tanggal: '2026-03-02',
				item: [{ barangId: 'b-map', satuan: 'buah', qty: '5', hargaSatuan: '500' }]
			})
		);
		await beli('BL-3', '2026-04-01', '10', '1500');

		const hasil = await opnameSah({}, { 'b-pulpen': '18', 'b-map': '6' }, 'BA-7');

		expect(hasil).toMatchObject({ status: 'SAH', nomorBa: 'BA-7' });
		const [kurang, tambah] = db.data.transaksi.slice(-2);
		expect(kurang).toMatchObject({
			jenis: 'KOREKSI_KURANG',
			tanggal: '2026-06-30',
			unitId: 'u-dinas-a',
			nomorDokumen: 'BA-7',
			status: 'AKTIF',
			total: '2000.00',
			item: [{ barangId: 'b-pulpen', qtyDasar: '2.00' }]
		});
		expect(tambah).toMatchObject({
			jenis: 'KOREKSI_TAMBAH',
			tanggal: '2026-06-30',
			nomorDokumen: 'BA-7',
			total: '500.00',
			item: [{ barangId: 'b-map', qtyDasar: '1.00' }]
		});
		expect(tambah.item[0].hargaSatuan).toBeUndefined();
		expect(db.data.audit.map((a) => a.aksi)).toContain('OPNAME_DISAHKAN');
	});

	test('tanpa selisih tidak membuat transaksi', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');

		await expect(opnameSah()).resolves.toMatchObject({ status: 'SAH' });

		expect(jenisTercatat()).toEqual(['PEMBELIAN']);
	});

	test('wajib nomor berita acara dan semua barang dihitung', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const opname = await buatOpname();

		await expect(sahkan(opname.id)).rejects.toMatchObject({
			status: 400,
			errors: { 'item[0].qtyFisik': expect.any(String) }
		});
		await hitungFisik(opname.id, { 'b-pulpen': '8' });
		await expect(sahkan(opname.id, '  ')).rejects.toMatchObject({
			status: 400,
			errors: { nomorBa: expect.any(String) }
		});
		expect(db.data.opname[0].status).toBe('DRAF');
		expect(jenisTercatat()).toEqual(['PEMBELIAN']);
	});

	test('ditolak bila stok buku berubah sejak hitungan disimpan', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const opname = await buatOpname();
		await hitungFisik(opname.id, { 'b-pulpen': '8' });
		await salur('KL-1', '2026-03-02', '1');

		await expect(sahkan(opname.id)).rejects.toMatchObject({
			status: 409,
			kode: 'STATUS_TIDAK_SESUAI'
		});
		expect(jenisTercatat()).toEqual(['PEMBELIAN', 'PENYALURAN']);
	});

	test('semua atau tidak sama sekali: kekurangan yang membuat stok nanti minus membatalkan seluruhnya', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await kirim(
			isian('PEMBELIAN', 'BL-2', {
				tanggal: '2026-03-02',
				item: [{ barangId: 'b-map', satuan: 'buah', qty: '5', hargaSatuan: '500' }]
			})
		);
		await salur('KL-1', '2026-07-02', '10');
		const opname = await buatOpname();
		await hitungFisik(opname.id, { 'b-pulpen': '8', 'b-map': '9' });
		const sebelum = structuredClone(db.data.transaksi);

		await expect(sahkan(opname.id)).rejects.toMatchObject({ status: 409, kode: 'STOK_KURANG' });

		expect(db.data.transaksi).toEqual(sebelum);
		expect(db.data.opname[0]).toMatchObject({ status: 'DRAF', nomorBa: null });
		expect(db.data.audit.map((a) => a.aksi)).not.toContain('OPNAME_DISAHKAN');
	});

	test('opname sah tidak bisa diubah atau disahkan lagi', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const sah = await opnameSah({}, { 'b-pulpen': '8' });

		await expect(hitungFisik(sah.id, { 'b-pulpen': '10' })).rejects.toMatchObject({
			status: 409,
			kode: 'STATUS_TIDAK_SESUAI'
		});
		await expect(sahkan(sah.id, 'BA-2')).rejects.toMatchObject({
			status: 409,
			kode: 'STATUS_TIDAK_SESUAI'
		});
		expect(jenisTercatat()).toEqual(['PEMBELIAN', 'KOREKSI_KURANG']);
		await expect(satu(sah.id)).resolves.toMatchObject({
			nomorBa: 'BA-1',
			item: [{ qtyBuku: '10.00', qtyFisik: '8.00' }]
		});
	});
});

describe('koreksi hasil opname', () => {
	test('membawa opnameId dan tidak bisa dibatalkan', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const sah = await opnameSah({}, { 'b-pulpen': '8' });
		const koreksi = db.data.transaksi.at(-1)!;
		const sebelum = structuredClone(db.data.transaksi);

		expect(koreksi.opnameId).toBe(sah.id);
		await expect(batal(koreksi.id)).rejects.toMatchObject({ status: 422, kode: 'KOREKSI_OPNAME' });
		expect(db.data.transaksi).toEqual(sebelum);
	});

	test('asal opname tidak bisa dikirim klien', async () => {
		const badan = isian('PEMBELIAN', 'BL-1', { item: [pulpen('1', { hargaSatuan: '1' })] });

		const t = await kirim({ ...badan, opnameId: 'palsu' } as typeof badan);

		expect(t.opnameId).toBeUndefined();
		await expect(batal(t.id)).resolves.toMatchObject({ status: 'BATAL' });
	});

	test('penopang koreksi ditolak batal tanpa menyuruh membatalkan koreksinya', async () => {
		const pembelian = await beli('BL-1', '2026-03-01', '10', '1000');
		await opnameSah({}, { 'b-pulpen': '8' });

		const galat = await batal(pembelian.id).catch((e) => e);

		expect(galat).toMatchObject({ status: 409, kode: 'STOK_KURANG' });
		expect(galat.message).toContain('Koreksi hasil stock opname tidak bisa dibatalkan');
		expect(galat.message).not.toContain('Batalkan dokumen itu');
	});
});

describe('asal kelebihan', () => {
	/** Stok 15: 5 sisa pembelian 1000, 10 pembelian 1500; 5 sudah disalurkan. */
	async function siapkan() {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const salurkan = await salur('KL-1', '2026-03-02', '5');
		await beli('BL-2', '2026-04-01', '10', '1500');
		return salurkan.item[0].id;
	}

	const isiAsal = (id: string, qtyFisik: string | null, asalItemId?: string) =>
		ambil(
			api.PUT('/api/opname/{id}/item', {
				params: { path: { id } },
				body: { item: [{ barangId: 'b-pulpen', qtyFisik, asalItemId }] }
			})
		);

	test('kelebihan berasal dinilai dengan harga beli penyaluran asalnya', async () => {
		const asal = await siapkan();
		const opname = await buatOpname();

		await expect(isiAsal(opname.id, '17', asal)).resolves.toMatchObject({
			item: [{ qtyFisik: '17.00', asalItemId: asal }]
		});
		await sahkan(opname.id);

		expect(db.data.transaksi.at(-1)).toMatchObject({
			jenis: 'KOREKSI_TAMBAH',
			total: '2000.00',
			item: [{ asalItemId: asal, qtyDasar: '2.00' }]
		});
	});

	test('menyimpan tanpa asal menghapus pilihannya, lalu harga penerimaan terakhir dipakai', async () => {
		const asal = await siapkan();
		const opname = await buatOpname();
		await isiAsal(opname.id, '17', asal);

		const kini = await isiAsal(opname.id, '17');
		await sahkan(opname.id);

		expect(kini.item[0].asalItemId).toBeUndefined();
		expect(db.data.transaksi.at(-1)).toMatchObject({ total: '3000.00' });
	});

	test('asal harus penyaluran barang dan unit itu, hanya untuk kelebihan, dan cukup banyak', async () => {
		const asal = await siapkan();
		const sesudah = await salur('KL-3', '2026-07-02', '1');
		const opname = await buatOpname();
		const ditolak = { status: 400, errors: { 'item[0].asalItemId': expect.any(String) } };

		await expect(isiAsal(opname.id, '15', asal)).rejects.toMatchObject(ditolak);
		await expect(isiAsal(opname.id, null, asal)).rejects.toMatchObject(ditolak);
		await expect(isiAsal(opname.id, '17', 'tidak-ada')).rejects.toMatchObject(ditolak);
		await expect(isiAsal(opname.id, '17', db.data.transaksi[0].item[0].id)).rejects.toMatchObject(
			ditolak
		);
		await expect(isiAsal(opname.id, '17', sesudah.item[0].id)).rejects.toMatchObject(ditolak);
		await expect(isiAsal(opname.id, '21', asal)).rejects.toMatchObject(ditolak);
	});

	test('melebihi yang belum dikembalikan ditolak saat disahkan dengan menyebut barang', async () => {
		const asal = await siapkan();
		await kirim(
			isian('KOREKSI_TAMBAH', 'KT-1', {
				tanggal: '2026-05-01',
				item: [pulpen('4', { asalItemId: asal })]
			})
		);
		const opname = await buatOpname();
		await isiAsal(opname.id, '21', asal);
		const sebelum = structuredClone(db.data.transaksi);

		await expect(sahkan(opname.id)).rejects.toMatchObject({
			status: 422,
			kode: 'KOREKSI_MELEBIHI',
			message: expect.stringContaining('Pulpen')
		});
		expect(db.data.transaksi).toEqual(sebelum);
	});
});

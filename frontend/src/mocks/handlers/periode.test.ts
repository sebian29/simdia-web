import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { ambil, api } from '../../lib/api/client.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';
import {
	batal,
	beli,
	buatOpname,
	buka,
	hitungFisik,
	isian,
	kirim,
	opnameSah,
	pindah,
	pulpen,
	sahkan,
	salur,
	sebagai,
	tutup
} from '../uji.ts';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-05T05:00:00Z') });
	db.reset();
	sebagai('p-pengguna');
});
afterEach(() => {
	server.resetHandlers();
	vi.useRealTimers();
});
afterAll(() => server.close());

const daftar = () => ambil(api.GET('/api/periode', { params: { query: {} } }));
const tertutup = { status: 409, kode: 'PERIODE_TERTUTUP' };
const belumBerubah = (sebelum: unknown) => expect(db.data.transaksi).toEqual(sebelum);

/** Opname sah oleh pengurus unit, lalu penutupan oleh pengelola; sesi kembali ke pengurus. */
async function tutupDenganOpname(unitId = 'u-dinas-a', semester: 1 | 2 = 1) {
	const sesi = db.data.sesiPenggunaId;
	sebagai(unitId === 'u-dinas-b' ? 'p-b' : 'p-pengguna');
	await opnameSah({
		unitId,
		semester,
		tanggal: semester === 1 ? '2026-06-30' : '2026-12-31'
	});
	sebagai('p-pengelola');
	await tutup(unitId, semester);
	sebagai(sesi);
}

function tambahPengurusB() {
	const contoh = db.data.pengguna.find((p) => p.id === 'p-pengguna')!;
	db.data.pengguna.push({
		...structuredClone(contoh),
		id: 'p-b',
		email: 'b@contoh.test',
		peran: [{ kode: 'PENGURUS_PENGGUNA', unitId: 'u-dinas-b', unitNama: 'Dinas Contoh B' }]
	});
}
beforeEach(tambahPengurusB);

describe('tutup dan buka', () => {
	test('perlu opname sah untuk unit dan semester itu', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await buatOpname();

		sebagai('p-pengelola');
		await expect(tutup()).rejects.toMatchObject({ status: 422, kode: 'OPNAME_BELUM_SAH' });
		sebagai('p-pengguna');
		await hitungFisik(db.data.opname[0].id, { 'b-pulpen': '10' });
		await sahkan(db.data.opname[0].id);

		sebagai('p-pengelola');
		await expect(tutup('u-dinas-a', 2)).rejects.toMatchObject({ kode: 'OPNAME_BELUM_SAH' });
		await expect(tutup('u-dinas-b', 1)).rejects.toMatchObject({ kode: 'OPNAME_BELUM_SAH' });
		await expect(tutup()).resolves.toMatchObject({
			unitId: 'u-dinas-a',
			tahun: 2026,
			semester: 1,
			status: 'TERTUTUP',
			ditutupPada: expect.any(String)
		});
		await expect(tutup()).rejects.toMatchObject({ status: 409, kode: 'STATUS_TIDAK_SESUAI' });
		expect(db.data.audit.at(-1)).toMatchObject({ aksi: 'PERIODE_DITUTUP' });
	});

	test('hanya periode:kelola; alasan wajib saat membuka dan tercatat di audit', async () => {
		await opnameSah();

		await expect(tutup()).rejects.toMatchObject({ status: 403 });
		sebagai('p-pimpinan');
		await expect(tutup()).rejects.toMatchObject({ status: 403 });

		sebagai('p-pengelola');
		await expect(buka()).rejects.toMatchObject({ status: 409, kode: 'STATUS_TIDAK_SESUAI' });
		await tutup();
		await expect(buka('u-dinas-a', 1, ' ')).rejects.toMatchObject({
			status: 400,
			errors: { alasan: expect.any(String) }
		});
		sebagai('p-pengguna');
		await expect(buka()).rejects.toMatchObject({ status: 403 });
		sebagai('p-pengelola');
		await expect(buka()).resolves.toMatchObject({ status: 'TERBUKA', ditutupPada: null });

		expect(db.data.audit.at(-1)).toMatchObject({
			aksi: 'PERIODE_DIBUKA',
			sesudah: { alasan: 'Ada salah catat' }
		});
		sebagai('p-pengguna');
		await expect(beli('BL-1', '2026-03-01', '1', '1000')).resolves.toBeTruthy();
	});

	test('daftar memuat semester tertutup dan semester beropname sah, sesuai cakupan', async () => {
		await opnameSah();
		await expect(daftar()).resolves.toMatchObject({
			total: 1,
			data: [{ unitId: 'u-dinas-a', semester: 1, status: 'TERBUKA', ditutupPada: null }]
		});

		sebagai('p-pengelola');
		await tutup();
		await expect(daftar()).resolves.toMatchObject({ total: 1, data: [{ status: 'TERTUTUP' }] });

		sebagai('p-pembantu');
		await expect(daftar()).resolves.toMatchObject({ total: 0 });
		sebagai('p-admin');
		await expect(daftar()).rejects.toMatchObject({ status: 403 });
	});
});

describe('semester tertutup tidak bisa berubah', () => {
	test('tidak bisa mencatat atau membatalkan transaksi bertanggal di dalamnya', async () => {
		const t = await beli('BL-1', '2026-03-01', '10', '1000');
		await tutupDenganOpname();
		const sebelum = structuredClone(db.data.transaksi);

		await expect(beli('BL-2', '2026-06-30', '1', '1000')).rejects.toMatchObject(tertutup);
		await expect(beli('BL-2', '2026-01-01', '1', '1000')).rejects.toMatchObject(tertutup);
		await expect(salur('KL-1', '2026-04-01', '999')).rejects.toMatchObject(tertutup);
		await expect(batal(t.id)).rejects.toMatchObject(tertutup);
		belumBerubah(sebelum);

		await expect(beli('BL-2', '2026-07-01', '1', '1000')).resolves.toBeTruthy();
		await expect(salur('KL-1', '2026-07-02', '11')).resolves.toBeTruthy();
		await expect(
			beli('BL-3', '2026-04-01', '1', '1000', { unitId: 'u-kuasa-a' })
		).resolves.toBeTruthy();
	});

	test('transfer ke unit yang semesternya tertutup ditolak', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await tutupDenganOpname('u-dinas-b');

		await expect(pindah('TF-1', '2026-04-01', '1')).rejects.toMatchObject(tertutup);
		await expect(pindah('TF-1', '2026-07-01', '1')).resolves.toBeTruthy();
	});

	test('tanggal mundur yang mengubah nilai transfer masuk di semester tertutup ditolak', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await pindah('TF-1', '2026-08-01', '4');
		await tutupDenganOpname('u-dinas-b', 2);
		const sebelum = structuredClone(db.data.transaksi);

		// Lapisan yang lebih tua dan lebih mahal akan diambil transfer itu.
		await expect(beli('BL-0', '2026-02-01', '10', '2000')).rejects.toMatchObject(tertutup);
		await expect(salur('KL-1', '2026-04-01', '6')).resolves.toBeTruthy();
		await expect(salur('KL-2', '2026-04-02', '1')).rejects.toMatchObject({ kode: 'STOK_KURANG' });
		expect(db.data.transaksi.slice(0, sebelum.length)).toEqual(sebelum);
	});

	test('tanggal mundur yang mengubah nilai pengeluaran di semester tertutup ditolak', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await salur('KL-1', '2026-07-02', '4');
		await tutupDenganOpname('u-dinas-a', 2);
		const sebelum = structuredClone(db.data.transaksi);

		await expect(beli('BL-0', '2026-02-01', '10', '2000')).rejects.toMatchObject(tertutup);
		belumBerubah(sebelum);
	});

	test('saldo semester tertutup tanpa transaksi pun tidak boleh bergeser', async () => {
		const t = await beli('BL-1', '2026-03-01', '10', '1000');
		await tutupDenganOpname('u-dinas-a', 2);
		const sebelum = structuredClone(db.data.transaksi);

		await expect(beli('BL-2', '2026-04-01', '1', '1000')).rejects.toMatchObject(tertutup);
		await expect(batal(t.id)).rejects.toMatchObject(tertutup);
		belumBerubah(sebelum);
	});

	test('pembatalan di semester terbuka yang mengubah semester tertutup unit lain ditolak', async () => {
		const murah = await beli('BL-1', '2026-03-01', '10', '1000');
		await beli('BL-2', '2026-03-02', '10', '2000');
		await pindah('TF-1', '2026-08-01', '4');
		await tutupDenganOpname('u-dinas-b', 2);
		const sebelum = structuredClone(db.data.transaksi);

		await expect(batal(murah.id)).rejects.toMatchObject(tertutup);
		belumBerubah(sebelum);
	});

	test('transfer ke semester tertutup tidak bisa dibatalkan dari unit asal', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		const transfer = await pindah('TF-1', '2026-04-01', '4');
		await tutupDenganOpname('u-dinas-b');
		const sebelum = structuredClone(db.data.transaksi);

		await expect(batal(transfer.id)).rejects.toMatchObject(tertutup);
		belumBerubah(sebelum);
	});

	test('koreksi opname yang menggeser saldo semester tertutup ditolak seluruhnya', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await tutupDenganOpname('u-dinas-a', 2);
		const draf = await buatOpname();
		await hitungFisik(draf.id, { 'b-pulpen': '8' });
		const sebelum = structuredClone(db.data.transaksi);

		await expect(sahkan(draf.id)).rejects.toMatchObject(tertutup);
		belumBerubah(sebelum);
		expect(db.data.opname.at(-1)).toMatchObject({ status: 'DRAF', nomorBa: null });
	});

	test('opname di semester tertutup tidak bisa dibuat atau disahkan', async () => {
		await opnameSah();
		const draf = await buatOpname();
		await hitungFisik(draf.id, {});
		sebagai('p-pengelola');
		await tutup();
		sebagai('p-pengguna');

		await expect(sahkan(draf.id)).rejects.toMatchObject(tertutup);
		await expect(hitungFisik(draf.id, {})).rejects.toMatchObject(tertutup);
		await expect(buatOpname({ tanggal: '2026-05-01' })).rejects.toMatchObject(tertutup);
	});
});

describe('semester harus sudah berakhir', () => {
	test('baru bisa ditutup sesudah hari terakhirnya lewat di Asia/Jakarta', async () => {
		// 23.59 WIB tanggal 30 Juni.
		vi.setSystemTime(new Date('2026-06-30T16:59:00Z'));
		await opnameSah();
		sebagai('p-pengelola');

		await expect(tutup()).rejects.toMatchObject({ status: 422, kode: 'SEMESTER_BELUM_BERAKHIR' });
		vi.setSystemTime(new Date('2026-06-30T17:00:00Z'));
		await expect(tutup()).resolves.toMatchObject({ status: 'TERTUTUP' });
	});
});

describe('opname sah harus masih sesuai saat menutup', () => {
	const usang = (nama: string) => ({
		status: 422,
		kode: 'OPNAME_USANG',
		message: expect.stringContaining(nama)
	});
	const map = (nomor: string, tanggal: string) =>
		kirim(
			isian('PEMBELIAN', nomor, {
				tanggal,
				item: [{ barangId: 'b-map', satuan: 'buah', qty: '3', hargaSatuan: '500' }]
			})
		);
	const coba = async () => {
		sebagai('p-pengelola');
		try {
			return await tutup();
		} finally {
			sebagai('p-pengguna');
		}
	};

	test('stok buku per tanggal opname berubah: ditolak sampai opname baru disahkan', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await opnameSah({}, { 'b-pulpen': '8' });
		await salur('KL-1', '2026-04-01', '1');

		await expect(coba()).rejects.toMatchObject(usang('Pulpen'));

		await opnameSah({}, {}, 'BA-2');
		await expect(coba()).resolves.toMatchObject({ status: 'TERTUTUP' });
	});

	test('barang yang baru ada sesudah opname dan bersisa di akhir semester harus tercantum', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await opnameSah({ tanggal: '2026-03-31' });
		await map('BL-2', '2026-05-01');

		await expect(coba()).rejects.toMatchObject(usang('Map folder plastik'));

		const baru = await buatOpname({ tanggal: '2026-03-31' });
		expect(baru.item.map((i) => [i.barangNama, i.qtyBuku])).toEqual([
			['Map folder plastik', '0.00'],
			['Pulpen', '10.00']
		]);
		await hitungFisik(baru.id, { 'b-map': '0', 'b-pulpen': '10' });
		await sahkan(baru.id);
		await expect(coba()).resolves.toMatchObject({ status: 'TERTUTUP' });
	});

	test('barang bertanggal mundur yang bersisa di tanggal opname harus tercantum', async () => {
		await opnameSah();
		await map('BL-1', '2026-02-01');

		await expect(coba()).rejects.toMatchObject(usang('Map folder plastik'));
	});

	test('mutasi sesudah tanggal opname tidak membuatnya usang', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await opnameSah({ tanggal: '2026-03-31' });
		await salur('KL-1', '2026-05-01', '10');

		await expect(coba()).resolves.toMatchObject({ status: 'TERTUTUP' });
	});

	test('draf yang lebih baru tidak menghalangi, tetapi tidak bisa diisi sesudah ditutup', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await opnameSah();
		const draf = await buatOpname();

		await expect(coba()).resolves.toMatchObject({ status: 'TERTUTUP' });
		await expect(hitungFisik(draf.id, { 'b-pulpen': '9' })).rejects.toMatchObject(tertutup);
	});
});

describe('pesan tidak menyebut unit di luar cakupan', () => {
	const pesanTolak = async (janji: Promise<unknown>) => {
		const galat = await janji.then(
			() => null,
			(e) => e
		);
		expect(galat).toMatchObject(tertutup);
		return galat.message as string;
	};

	test('transfer ke, dan tanggal mundur yang menggeser, unit lain: kalimat umum', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await pindah('TF-1', '2026-08-01', '4');
		await tutupDenganOpname('u-dinas-b', 2);

		for (const janji of [
			() => pindah('TF-2', '2026-09-01', '1'),
			() => beli('BL-0', '2026-02-01', '10', '2000')
		]) {
			const pesan = await pesanTolak(janji());
			expect(pesan).not.toContain('Dinas Contoh B');
			expect(pesan).toContain('unit lain');
		}
	});

	test('yang di dalam cakupan lebih dulu disebut', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await pindah('TF-1', '2026-08-01', '4');
		await tutupDenganOpname('u-dinas-b', 2);
		await tutupDenganOpname('u-dinas-a', 2);

		const pesan = await pesanTolak(beli('BL-0', '2026-02-01', '10', '2000'));

		expect(pesan).toContain('Dinas Contoh A');
		expect(pesan).not.toContain('Dinas Contoh B');
	});

	test('pelaku yang mencakup kedua unit tetap diberi nama', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await tutupDenganOpname('u-dinas-b', 2);
		db.data.pengguna.find((p) => p.id === 'p-pengguna')!.peran[0].unitId = 'u-pemda';

		await expect(pindah('TF-1', '2026-09-01', '1')).rejects.toMatchObject({
			message: expect.stringContaining('Dinas Contoh B')
		});
	});
});

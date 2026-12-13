import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { keSen } from '../../lib/angka.ts';
import { db } from '../db.ts';
import { server } from '../server.ts';
import {
	batal,
	beli,
	isian,
	kirim,
	laporan,
	opnameSah,
	pindah,
	pulpen,
	salur,
	sebagai,
	type JenisLaporan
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

type Tabel = Awaited<ReturnType<typeof laporan>>;

/** Baris sebagai objek judul kolom ke isi. */
const sebut = (t: Tabel) =>
	t.baris.map((b) => Object.fromEntries(t.kolom.map((k, i) => [k, b[i]])));
const totalnya = (t: Tabel) => Object.fromEntries(t.kolom.map((k, i) => [k, t.total[i]]));
const sen = (s: string) => (s ? keSen(s) : 0);

/** Harga ganjil, biaya, transfer, rusak, dan koreksi di dua semester dan dua unit. */
async function skenario() {
	await kirim(
		isian('PEMBELIAN', 'BL-1', {
			tanggal: '2026-01-10',
			item: [pulpen('1', { satuan: 'box', hargaSatuan: '99999' })],
			biaya: [{ jenis: 'ONGKOS_KIRIM', nilai: '1' }]
		})
	);
	await beli('BL-2', '2026-02-01', '7', '1234.57');
	await beli('BL-3', '2026-02-02', '3', '999.99', { unitId: 'u-kuasa-a' });
	await kirim(
		isian('PEMBELIAN', 'BL-4', {
			tanggal: '2026-02-03',
			item: [{ barangId: 'b-map', satuan: 'buah', qty: '3', hargaSatuan: '333.33' }]
		})
	);
	await salur('KL-1', '2026-03-01', '5');
	await pindah('TF-1', '2026-03-02', '9', { unitTujuanId: 'u-kuasa-a' });
	await kirim(
		isian('RUSAK_USANG', 'RS-1', { tanggal: '2026-04-01', item: [pulpen('1')] })
	);
	await salur('KL-2', '2026-07-02', '2.5', { unitId: 'u-kuasa-a' });
	await beli('BL-5', '2026-08-01', '10', '1500');
	await salur('KL-3', '2026-09-01', '6');
}

describe('hak, cakupan, dan isian', () => {
	test('butuh laporan:baca dan unit dalam cakupan', async () => {
		sebagai(null);
		await expect(laporan('persediaan')).rejects.toMatchObject({ status: 401 });
		sebagai('p-admin');
		await expect(laporan('persediaan')).rejects.toMatchObject({ status: 403 });
		sebagai('p-pembantu');
		await expect(laporan('persediaan')).rejects.toMatchObject({ status: 404 });
		await expect(laporan('persediaan', { unitId: 'u-kuasa-a' })).resolves.toBeTruthy();
		sebagai('p-auditor');
		await expect(laporan('persediaan', { unitId: 'u-pemda' })).resolves.toBeTruthy();
	});

	test('periode dan barang diperiksa', async () => {
		await expect(
			laporan('persediaan', { dari: '2026-06-30', sampai: '2026-01-01' })
		).rejects.toMatchObject({ status: 400, errors: { sampai: expect.any(String) } });
		await expect(laporan('persediaan', { dari: '2026-02-30' })).rejects.toMatchObject({
			status: 400,
			errors: { dari: expect.any(String) }
		});
		await expect(laporan('kartu-barang')).rejects.toMatchObject({
			status: 400,
			errors: { barangId: expect.any(String) }
		});
		await expect(laporan('tidak-ada' as JenisLaporan)).rejects.toMatchObject({ status: 404 });
	});

	test('PDF dan Excel butuh laporan:ekspor dan belum dibuat oleh data tiruan', async () => {
		await expect(laporan('persediaan', { format: 'pdf' })).rejects.toMatchObject({
			status: 501,
			message: 'Tersedia setelah backend tersambung'
		});

		const peran = db.data.peran.find((p) => p.kode === 'PENGURUS_PENGGUNA')!;
		peran.hak = peran.hak.filter((h) => h !== 'laporan:ekspor');
		await expect(laporan('persediaan', { format: 'xlsx' })).rejects.toMatchObject({
			status: 403
		});
		await expect(laporan('persediaan')).resolves.toBeTruthy();
	});
});

describe('kepala dan tanda tangan', () => {
	test('dari unit yang dipilih', async () => {
		const t = await laporan('persediaan');

		expect(t.judul).toBe('Laporan Persediaan');
		expect(t.kepala).toMatchObject({
			'Unit kerja': 'Dinas Contoh A',
			'Kode lokasi': '00.01',
			Periode: '1 Januari 2026 s.d. 30 Juni 2026'
		});
		expect(t.ttd).toEqual(db.data.unit.find((u) => u.id === 'u-dinas-a')!.pejabat);
		expect(t.baris).toEqual([]);
	});
});

describe('laporan persediaan', () => {
	const seimbang = (t: Tabel) => {
		for (const b of [...sebut(t), totalnya(t)]) {
			expect(sen(b['Saldo awal (Rp)']) + sen(b['Masuk (Rp)'])).toBe(
				sen(b['Keluar (Rp)']) + sen(b['Saldo akhir (Rp)'])
			);
		}
		for (const b of sebut(t)) {
			expect(sen(b['Saldo awal jumlah']) + sen(b['Masuk jumlah'])).toBe(
				sen(b['Keluar jumlah']) + sen(b['Saldo akhir jumlah'])
			);
		}
		for (const kolom of ['Saldo awal (Rp)', 'Masuk (Rp)', 'Keluar (Rp)', 'Saldo akhir (Rp)']) {
			expect(sen(totalnya(t)[kolom])).toBe(sebut(t).reduce((a, b) => a + sen(b[kolom]), 0));
		}
	};

	test('seimbang per baris dan total, sampai sen, termasuk unit di bawahnya', async () => {
		await skenario();

		for (const unitId of ['u-dinas-a', 'u-kuasa-a']) {
			for (const [dari, sampai] of [
				['2026-01-01', '2026-06-30'],
				['2026-07-01', '2026-12-31'],
				['2026-01-01', '2026-12-31']
			]) {
				seimbang(await laporan('persediaan', { unitId, dari, sampai }));
			}
		}

		const induk = await laporan('persediaan');
		expect(sebut(induk).map((b) => b['Nama barang'])).toEqual(['Map folder plastik', 'Pulpen']);
		// 12 + 7 + 3 + 9 (transfer masuk di unit bawah); keluar 5 + 9 + 1.
		expect(sebut(induk)[1]).toMatchObject({
			'Masuk jumlah': '31.00',
			'Keluar jumlah': '15.00',
			'Saldo akhir jumlah': '16.00'
		});
	});

	test('saldo awal semester II sama dengan saldo akhir semester I', async () => {
		await skenario();

		const satu = await laporan('persediaan');
		const dua = await laporan('persediaan', { dari: '2026-07-01', sampai: '2026-12-31' });

		expect(sebut(dua).map((b) => [b['Saldo awal jumlah'], b['Saldo awal (Rp)']])).toEqual(
			sebut(satu).map((b) => [b['Saldo akhir jumlah'], b['Saldo akhir (Rp)']])
		);
		expect(totalnya(dua)['Saldo awal (Rp)']).toBe(totalnya(satu)['Saldo akhir (Rp)']);
	});

	test('transaksi batal tidak dihitung', async () => {
		const t = await beli('BL-1', '2026-03-01', '10', '1000');
		await batal(t.id);

		await expect(laporan('persediaan')).resolves.toMatchObject({ baris: [] });
	});
});

describe('kartu barang', () => {
	const kartu = (ubahan = {}) => laporan('kartu-barang', { barangId: 'b-pulpen', ...ubahan });

	test('harga beli per lapisan dan saldo berjalan', async () => {
		await beli('BL-1', '2026-03-01', '10', '52000');
		await beli('BL-2', '2026-03-02', '10', '55000');
		await salur('KL-1', '2026-07-01', '12');

		const t = await kartu({ dari: '2026-07-01', sampai: '2026-12-31' });

		expect(t.kepala).toMatchObject({ Barang: 'Pulpen', Satuan: 'pcs' });
		expect(
			sebut(t).map((b) => [
				b['Uraian'],
				b['Harga satuan (Rp)'],
				b['Keluar jumlah'],
				b['Keluar (Rp)'],
				b['Saldo jumlah'],
				b['Saldo (Rp)']
			])
		).toEqual([
			['Saldo awal', '52000.00', '', '', '10.00', '520000.00'],
			['Saldo awal', '55000.00', '', '', '20.00', '1070000.00'],
			['Penyaluran', '52000.00', '10.00', '520000.00', '10.00', '550000.00'],
			['Penyaluran', '55000.00', '2.00', '110000.00', '8.00', '440000.00']
		]);
		expect(sebut(t)[2]).toMatchObject({ 'Nomor dokumen': 'KL-1', 'Tanggal beli': '2026-03-01' });
		expect(totalnya(t)).toMatchObject({
			'Keluar jumlah': '12.00',
			'Keluar (Rp)': '630000.00',
			'Saldo jumlah': '8.00',
			'Saldo (Rp)': '440000.00'
		});
	});

	test('transfer antar unit bawahan tercatat keluar lalu masuk dengan harga yang sama', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await pindah('TF-1', '2026-03-02', '4', { unitTujuanId: 'u-kuasa-a' });

		expect(
			sebut(await kartu()).map((b) => [
				b['Uraian'],
				b['Unit'],
				b['Harga satuan (Rp)'],
				b['Saldo (Rp)']
			])
		).toEqual([
			['Pembelian', 'Dinas Contoh A', '1000.00', '10000.00'],
			['Pengeluaran internal', 'Dinas Contoh A', '1000.00', '6000.00'],
			['Penerimaan internal', 'UPT Contoh A', '1000.00', '10000.00']
		]);
	});
});

describe('buku', () => {
	const dokumen = async (jenis: JenisLaporan) =>
		sebut(await laporan(jenis)).map((b) => b['Nomor dokumen']);

	test('penerimaan, pengeluaran, penyaluran, dan daftar rusak memuat jenisnya masing-masing', async () => {
		await skenario();

		expect(await dokumen('penerimaan')).toEqual(['BL-1', 'BL-2', 'BL-3', 'BL-4', 'TF-1', 'TF-1']);
		// Satu baris per lapisan yang terambil.
		expect(await dokumen('pengeluaran')).toEqual(['KL-1', 'TF-1', 'TF-1', 'RS-1']);
		expect(await dokumen('penyaluran')).toEqual(['KL-1']);
		expect(await dokumen('rusak-usang')).toEqual(['RS-1']);
	});

	test('total buku sama dengan mutasi di laporan persediaan', async () => {
		await skenario();
		const persediaan = totalnya(await laporan('persediaan'));

		expect(totalnya(await laporan('penerimaan'))['Nilai (Rp)']).toBe(persediaan['Masuk (Rp)']);
		expect(totalnya(await laporan('pengeluaran'))['Nilai (Rp)']).toBe(persediaan['Keluar (Rp)']);
	});

	test('transfer keluar cakupan tampil sebagai pengeluaran internal dengan unit tujuan', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await pindah('TF-1', '2026-03-02', '4');

		expect(sebut(await laporan('pengeluaran'))).toMatchObject([
			{
				Jenis: 'Pengeluaran internal',
				'Tujuan atau penerima': 'Dinas Contoh B',
				'Tanggal beli': '2026-03-01',
				Jumlah: '4.00',
				'Harga satuan (Rp)': '1000.00',
				'Nilai (Rp)': '4000.00'
			}
		]);
		await expect(laporan('penerimaan', { dari: '2026-03-02' })).resolves.toMatchObject({
			baris: []
		});
	});

	test('berita acara hanya memuat opname sah di dalam periode', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await opnameSah({}, { 'b-pulpen': '8' }, 'BA-9');

		expect(sebut(await laporan('berita-acara-opname'))).toMatchObject([
			{
				'Nomor berita acara': 'BA-9',
				'Nama barang': 'Pulpen',
				'Stok buku jumlah': '10.00',
				'Fisik jumlah': '8.00',
				'Selisih jumlah': '-2.00',
				Keterangan: 'Kurang'
			}
		]);
		await expect(
			laporan('berita-acara-opname', { dari: '2026-07-01', sampai: '2026-12-31' })
		).resolves.toMatchObject({ baris: [] });
	});
});

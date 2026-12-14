import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { keSen } from '../../lib/angka.ts';
import { JUDUL_LAPORAN } from '../../lib/laporan.ts';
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
type Bagian = Tabel['lampiran'][number];

/** Judul kolom, didahului grupnya bila ada. */
const nama = (t: Bagian) => t.kolom.map((k) => (k.grup ? `${k.grup} > ${k.judul}` : k.judul));
const sebut = (t: Bagian) => t.baris.map((b) => Object.fromEntries(nama(t).map((k, i) => [k, b[i]])));
const totalnya = (t: Bagian) => Object.fromEntries(nama(t).map((k, i) => [k, t.total[i]]));
const sen = (s: string) => (s ? keSen(s) : 0);

/** Harga ganjil, biaya, transfer, rusak, dan penyaluran di dua semester dan dua unit. */
async function skenario() {
	await kirim(
		isian('PEMBELIAN', 'BL-1', {
			tanggal: '2026-01-10',
			namaDokumen: 'Kuitansi',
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
	await salur('KL-1', '2026-03-01', '5', { sppbNomor: 'SPPB-7', sppbTanggal: '2026-02-27' });
	await pindah('TF-1', '2026-03-02', '9', { unitTujuanId: 'u-kuasa-a' });
	await kirim(
		isian('RUSAK_USANG', 'RS-1', {
			tanggal: '2026-04-01',
			statusPenggunaan: 'Tidak digunakan',
			item: [pulpen('1')]
		})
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

	test.each(Object.keys(JUDUL_LAPORAN) as JenisLaporan[])(
		'%s: tiap baris dan total selebar kolomnya',
		async (jenis) => {
			await skenario();
			await opnameSah();

			const t = await laporan(jenis, { barangId: 'b-pulpen' });

			expect(t.baris.length).toBeGreaterThan(0);
			for (const bagian of [t, ...t.lampiran]) {
				for (const baris of bagian.baris) expect(baris).toHaveLength(bagian.kolom.length);
				if (bagian.total.length) expect(bagian.total).toHaveLength(bagian.kolom.length);
			}
		}
	);
});

describe('kepala, judul, dan tanda tangan', () => {
	test('buku tanpa tanda tangan, kepala menyebut pemegang barang', async () => {
		const t = await laporan('penerimaan', { dari: '2026-01-01', sampai: '2026-12-31' });

		expect(t.judul).toEqual(['BUKU PENERIMAAN PERSEDIAAN', 'TAHUN 2026']);
		expect(t.kepala).toMatchObject({
			'Kuasa Pengguna Barang': '-',
			'Pengguna Barang': 'Dinas Contoh A'
		});
		expect(t.kepala).not.toHaveProperty('Periode');
		expect(t.ttd).toEqual([]);

		const upt = await laporan('penerimaan', { unitId: 'u-kuasa-a' });
		expect(upt.kepala).toMatchObject({
			'Kuasa Pengguna Barang': 'UPT Contoh A',
			'Pengguna Barang': 'Dinas Contoh A',
			Periode: '1 Januari 2026 s.d. 30 Juni 2026'
		});
	});

	test('laporan semester bertanda tangan satu pihak, dengan tempat dan tanggal', async () => {
		const t = await laporan('persediaan');

		expect(t.judul).toEqual(['LAPORAN PERSEDIAAN', 'SEMESTER I', 'TAHUN 2026']);
		expect(t.ttd).toEqual([
			{
				posisi: 'kanan',
				pengantar: 'Kota Contoh, 13 Desember 2026',
				jabatan: 'Pengguna Barang',
				nama: 'Pejabat Contoh 2',
				nip: expect.stringMatching(/^\d{18}$/)
			}
		]);
		const upt = await laporan('persediaan', { unitId: 'u-kuasa-a' });
		expect(upt.ttd[0].jabatan).toBe('Kuasa Pengguna Barang');
	});
});

describe('buku mutasi', () => {
	test('penerimaan mengikuti kolom II.I.3', async () => {
		await skenario();
		const t = await laporan('penerimaan');

		expect(nama(t)).toEqual([
			'No.',
			'Dokumen > Tanggal',
			'Dokumen > Nomor',
			'Dokumen > Nama',
			'Kode Barang',
			'Nama Barang',
			'Spesifikasi Barang > NUSP',
			'Spesifikasi Barang > Spesifikasi Nama Barang',
			'Jumlah',
			'Satuan Barang',
			'Harga Satuan (Rp)',
			'Nilai Total (Rp)',
			'Keterangan'
		]);
		expect(sebut(t)[0]).toMatchObject({
			'Dokumen > Nama': 'Kuitansi',
			'Kode Barang': '1.1.7.01.03.01.001',
			'Nama Barang': 'Alat Tulis',
			'Spesifikasi Barang > NUSP': '1.1.7.01.03.01.001.0001',
			'Spesifikasi Barang > Spesifikasi Nama Barang': 'Pulpen'
		});
	});

	test('penyaluran membawa BAST, SPPB, dan penerima', async () => {
		await skenario();

		expect(sebut(await laporan('penyaluran'))).toMatchObject([
			{
				'BAST > Nomor': 'KL-1',
				'SPPB > Tanggal': '2026-02-27',
				'SPPB > Nomor': 'SPPB-7',
				Penerima: 'Bidang Umum'
			}
		]);
	});

	test('tiap buku memuat jenisnya masing-masing', async () => {
		await skenario();
		const nomor = async (jenis: JenisLaporan, kolom: string) =>
			sebut(await laporan(jenis)).map((b) => b[kolom]);

		expect(await nomor('penerimaan', 'Dokumen > Nomor')).toEqual([
			'BL-1',
			'BL-2',
			'BL-3',
			'BL-4',
			'TF-1',
			'TF-1'
		]);
		// Satu baris per lapisan yang terambil.
		expect(await nomor('pengeluaran', 'Dokumen > Nomor')).toEqual(['KL-1', 'TF-1', 'TF-1', 'RS-1']);
		expect(await nomor('rusak-usang', 'Berita Acara Perubahan Fisik > Nomor')).toEqual(['RS-1']);
	});

	test('daftar BMD rusak diapit subtotal kode', async () => {
		await skenario();
		const t = await laporan('daftar-rusak');

		expect(sebut(t).map((b) => b['Kode Barang'])).toEqual([
			'1.1.7',
			'1.1.7.01',
			'1.1.7.01.03',
			'1.1.7.01.03.01',
			'1.1.7.01.03.01.001'
		]);
		expect(sebut(t)[4]).toMatchObject({
			'Cara Perolehan': 'Pembelian',
			'Status Penggunaan': 'Tidak digunakan'
		});
		expect(sebut(t)[0]['Nilai Total (Rp)']).toBe(totalnya(t)['Nilai Total (Rp)']);
	});
});

describe('posisi persediaan', () => {
	test('mutasi seimbang per objek dan total, sampai sen, termasuk unit di bawahnya', async () => {
		await skenario();

		for (const unitId of ['u-dinas-a', 'u-kuasa-a']) {
			for (const [dari, sampai] of [
				['2026-01-01', '2026-06-30'],
				['2026-07-01', '2026-12-31'],
				['2026-01-01', '2026-12-31']
			]) {
				const t = await laporan('mutasi', { unitId, dari, sampai });
				for (const b of [...sebut(t), totalnya(t)]) {
					expect(sen(b['Saldo Awal (Rp)']) + sen(b['Nilai Mutasi Tambah (Rp)'])).toBe(
						sen(b['Nilai Mutasi Kurang (Rp)']) + sen(b['Saldo Akhir (Rp)'])
					);
				}
			}
		}
	});

	test('saldo awal semester II sama dengan saldo akhir semester I', async () => {
		await skenario();

		const satu = await laporan('mutasi');
		const dua = await laporan('mutasi', { dari: '2026-07-01', sampai: '2026-12-31' });

		expect(totalnya(dua)['Saldo Awal (Rp)']).toBe(totalnya(satu)['Saldo Akhir (Rp)']);
	});

	test('posisi akhir cocok dengan mutasi, satu baris per harga satuan', async () => {
		await skenario();

		const posisi = await laporan('persediaan');
		const gerak = await laporan('mutasi');

		expect(totalnya(posisi)['Nilai Total Akhir Persediaan (Rp)']).toBe(
			totalnya(gerak)['Saldo Akhir (Rp)']
		);
		const harga = sebut(posisi)
			.filter((b) => b['Spesifikasi Barang > Spesifikasi Nama Barang'] === 'Pulpen')
			.map((b) => b['Harga Satuan (Rp)']);
		expect(harga.length).toBeGreaterThan(1);
		expect(new Set(harga).size).toBe(harga.length);
	});

	test('total buku sama dengan mutasi', async () => {
		await skenario();
		const gerak = totalnya(await laporan('mutasi'));

		expect(totalnya(await laporan('penerimaan'))['Nilai Total (Rp)']).toBe(
			gerak['Nilai Mutasi Tambah (Rp)']
		);
		expect(totalnya(await laporan('pengeluaran'))['Nilai Total (Rp)']).toBe(
			gerak['Nilai Mutasi Kurang (Rp)']
		);
	});

	test('transaksi batal tidak dihitung', async () => {
		const t = await beli('BL-1', '2026-03-01', '10', '1000');
		await batal(t.id);

		await expect(laporan('persediaan')).resolves.toMatchObject({ baris: [] });
	});
});

describe('rekapitulasi per level unit kerja', () => {
	const rekap = (tingkat: 'urusan' | 'bidang' | 'opd' | 'sub' | 'semua', unitId = 'u-pemda') => {
		sebagai('p-auditor');
		return laporan('rekapitulasi', { unitId, tingkat, dari: '2026-07-01', sampai: '2026-12-31' });
	};
	const uraian = (t: Tabel, kolom: string) => sebut(t).map((b) => b[kolom]);

	test('nilai total tiap tingkat sama dengan saldo akhir laporan mutasi unit yang sama', async () => {
		await skenario();
		sebagai('p-auditor');
		const acuan = totalnya(
			await laporan('mutasi', { unitId: 'u-pemda', dari: '2026-07-01', sampai: '2026-12-31' })
		);

		for (const tingkat of ['urusan', 'bidang', 'opd', 'sub', 'semua'] as const) {
			const total = totalnya(await rekap(tingkat));
			expect(total['Nilai Total (Rp)'], tingkat).toBe(acuan['Saldo Akhir (Rp)']);
		}
	});

	test('kolom dan judul mengikuti format IV.I.17 tanpa tanda tangan', async () => {
		await skenario();

		const t = await rekap('opd');

		expect(t.kolom.map((k) => k.judul)).toEqual([
			'No.',
			'Nama Pengguna Barang',
			'Kode Barang',
			'Nama Barang',
			'Jumlah',
			'Nilai Total (Rp)'
		]);
		expect(t.judul.slice(0, 2)).toEqual(['REKAPITULASI PERSEDIAAN', 'MENURUT JENIS']);
		expect(t.judul).toContain('SEMESTER II');
		expect(t.ttd).toEqual([]);
		expect(new Set(uraian(t, 'Kode Barang'))).toEqual(new Set(['1.1.7']));
	});

	test('baris mengikuti tingkat: urusan, bidang, OPD, lalu sub satuan kerja', async () => {
		await skenario();

		// Unit puncak tanpa persediaan sendiri tidak ikut ditulis.
		expect(uraian(await rekap('urusan'), 'Nama Urusan')).toEqual(['URUSAN WAJIB PELAYANAN DASAR']);
		expect(uraian(await rekap('bidang'), 'Nama Bidang')).toContain('Kesehatan');
		expect(uraian(await rekap('opd'), 'Nama Pengguna Barang')).toEqual([
			'Dinas Contoh A',
			'Dinas Contoh B'
		]);
		expect(uraian(await rekap('sub'), 'Nama Sub Satuan Kerja')).toContain('UPT Contoh A');
	});

	test('semua tingkat: tiap unit ditulis di bawah induknya dengan nomor berjenjang', async () => {
		await skenario();

		const t = await rekap('semua');

		expect(t.kolom[1].judul).toBe('Urusan / Bidang / Pengguna Barang / Sub Satuan Kerja');
		expect(sebut(t).map((b, i) => [b['No.'], b[t.kolom[1].judul], t.tingkatBaris![i]])).toEqual([
			['1', 'URUSAN WAJIB PELAYANAN DASAR', 0],
			['1.1', 'Pendidikan', 1],
			['1.1.1', 'Dinas Contoh A', 2],
			['1.1.1.1', 'Dinas Contoh A', 3],
			['1.1.1.2', 'UPT Contoh A', 3],
			['1.2', 'Kesehatan', 1],
			['1.2.1', 'Dinas Contoh B', 2],
			['1.2.1.1', 'Dinas Contoh B', 3],
			['1.2.1.2', 'UPT Contoh B', 3]
		]);
	});

	test('semua tingkat: nilai induk sama dengan jumlah anak langsungnya', async () => {
		await skenario();

		const t = await rekap('semua');
		const baris = sebut(t);

		baris.forEach((induk) => {
			const anak = baris.filter(
				(b) => b['No.'].startsWith(`${induk['No.']}.`) && b['No.'].split('.').length === induk['No.'].split('.').length + 1
			);
			if (!anak.length) return;
			expect(
				anak.reduce((a, b) => a + sen(b['Nilai Total (Rp)']), 0),
				induk['No.']
			).toBe(sen(induk['Nilai Total (Rp)']));
		});
		expect(sen(totalnya(t)['Nilai Total (Rp)'])).toBe(sen(baris[0]['Nilai Total (Rp)']));
	});

	test('semua tingkat: OPD tanpa sub satuan kerja tidak diulang', async () => {
		await skenario();
		db.data.unit = db.data.unit.filter((u) => u.id !== 'u-kuasa-b');

		const t = await rekap('semua');

		expect(sebut(t).filter((b) => b[t.kolom[1].judul] === 'Dinas Contoh B')).toHaveLength(1);
	});

	test('tingkat tidak dikenal ditolak', async () => {
		await expect(rekap('kecamatan' as 'opd')).rejects.toMatchObject({
			status: 400,
			errors: { tingkat: expect.any(String) }
		});
	});
});

describe('kartu barang', () => {
	const kartu = (ubahan = {}) => laporan('kartu-barang', { barangId: 'b-pulpen', ...ubahan });
	const S = 'Sisa/Saldo Barang Tersedia';

	test('saldo ditulis per harga satuan sesudah tiap mutasi', async () => {
		await beli('BL-1', '2026-03-01', '10', '52000');
		await beli('BL-2', '2026-03-02', '10', '55000');
		await salur('KL-1', '2026-07-01', '12');

		const t = await kartu({ dari: '2026-07-01', sampai: '2026-12-31' });

		expect(t.kepala).toMatchObject({
			'Nama Barang': 'Alat Tulis',
			'Spesifikasi Nama Barang': 'Pulpen',
			'Satuan Barang': 'pcs'
		});
		expect(
			sebut(t).map((b) => [
				b['Tanggal'],
				b['Keluar > Jumlah'],
				b['Keluar > Harga Satuan (Rp)'],
				b[`${S} > Jumlah`],
				b[`${S} > Harga Satuan (Rp)`]
			])
		).toEqual([
			['2026-07-01', '', '', '10.00', '52000.00'],
			['', '', '', '10.00', '55000.00'],
			['2026-07-01', '10.00', '52000.00', '10.00', '55000.00'],
			['2026-07-01', '2.00', '55000.00', '8.00', '55000.00']
		]);
		expect(t.total).toEqual([]);
		expect(t.ttd).toEqual([]);
	});
});

describe('berita acara opname', () => {
	test('satu dokumen dari opname sah: narasi, tabel, tiga tanda tangan, lampiran', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await opnameSah({}, { 'b-pulpen': '8' }, 'BA-9');

		const t = await laporan('berita-acara-opname');

		expect(t.judul).toEqual([
			'BERITA ACARA INVENTARISASI FISIK PERSEDIAAN (STOCK OPNAME)',
			'Nomor : BA-9'
		]);
		expect(t.narasi[0]).toContain('Selasa tanggal 30 bulan Juni tahun 2026');
		expect(sebut(t)).toMatchObject([
			{
				'Kode Barang': '1.1.7.01.03.01.001',
				'Nama Barang': 'Alat Tulis',
				Jumlah: '8.00',
				'Nilai (Rp)': '8000.00',
				'Ket.': 'Kurang 2'
			}
		]);
		expect(t.ttd.map((p) => p.posisi)).toEqual(['kiri', 'kanan', 'tengah']);
		expect(t.ttd[2].pengantar).toBe('Mengetahui,');
		expect(sebut(t.lampiran[0])).toMatchObject([
			{ 'Spesifikasi Nama Barang': 'Pulpen', Jumlah: '8.00', 'Nilai Total (Rp)': '8000.00' }
		]);
	});

	test('tanpa opname sah dalam periode, atau hanya di unit bawahnya, kosong', async () => {
		await beli('BL-1', '2026-03-01', '10', '1000');
		await opnameSah();

		for (const query of [{ dari: '2026-07-01', sampai: '2026-12-31' }, { unitId: 'u-kuasa-a' }]) {
			await expect(laporan('berita-acara-opname', query)).resolves.toMatchObject({
				baris: [],
				ttd: [],
				lampiran: []
			});
		}
	});
});

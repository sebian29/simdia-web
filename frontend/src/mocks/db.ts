import type { components } from '#lib/api/schema.d.ts';
import { hariIni } from '../lib/transaksi.ts';
import { contohBesar } from './contohBesar.ts';
import { kelompokKejadian, type StokBarang } from './stok.ts';

type Skema = components['schemas'];

export type AkunMock = Skema['Pengguna'] & {
	password: string;
	wajibGantiPassword: boolean;
	/** Tidak ada sampai pengguna mengisinya, juga pada data tersimpan lama. */
	foto?: string | null;
	preferensi?: Skema['Preferensi'];
};

/** Potret saldo disimpan bersama pengajuan; `tindakan` dihitung per pemanggil saat dibaca. */
export type TutupBukuMock = Omit<Skema['TutupBuku'], 'tindakan' | 'unitNama'> & {
	saldo: Skema['SaldoTutupBuku'][];
	/** Akun yang mengajukan; ia tidak boleh menyetujui atau mengesahkan. */
	pengajuId: string;
};

export interface DataMock {
	unit: Skema['Unit'][];
	pengguna: AkunMock[];
	peran: Skema['Peran'][];
	satuan: Skema['SatuanBarang'][];
	/** `punyaAnak` dihitung saat dibaca, tidak disimpan. */
	kodeBarang: Omit<Skema['KodeBarang'], 'punyaAnak'>[];
	/** `bolehUbah` bergantung pada pemanggil, jadi dihitung saat dibaca. */
	barang: Omit<Skema['Barang'], 'bolehUbah'>[];
	transaksi: Skema['Transaksi'][];
	/** `Idempotency-Key` per pengguna ke id transaksi; tidak ada pada data tersimpan lama. */
	idempoten?: Record<string, string>;
	opname: Skema['Opname'][];
	periode: Skema['Periode'][];
	tutupBuku: TutupBukuMock[];
	/** Proses ekspor/impor beserta id akun pemiliknya. */
	pekerjaan: (Skema['Pekerjaan'] & { pemilik: string })[];
	identitas: Skema['Identitas'];
	audit: Skema['Audit'][];
	sesiPenggunaId: string | null;
	tokenReset: { token: string; penggunaId: string; berlakuSampai: number }[];
}

const KUNCI = 'simdia.mock.v5';
export const PASSWORD_CONTOH = 'Contoh-sandi-123';

const nip = (n: number) => String(n).padStart(18, '0');

function unitContoh(): Skema['Unit'][] {
	const unit = (
		id: string,
		parentId: string | null,
		jenis: Skema['JenisUnit'],
		kodeLokasi: string,
		nama: string,
		nomor: number
	): Skema['Unit'] => ({
		id,
		parentId,
		jenis,
		kodeLokasi,
		nama,
		punyaGudang: jenis !== 'PENGELOLA',
		pejabat: [
			{
				jabatan: jenis === 'PENGELOLA' ? 'Pengelola Barang' : 'Pengguna Barang',
				nama: `Pejabat Contoh ${nomor}`,
				nip: nip(100 + nomor),
					pangkat: 'Pembina (IV/a)'
			},
			{
					jabatan: 'Pengurus Barang',
					nama: `Pengurus Contoh ${nomor}`,
					nip: nip(200 + nomor),
					pangkat: 'Penata (III/c)'
				}
		],
		aktif: true
	});

	const hasil: Skema['Unit'][] = [
		unit('u-pemda', null, 'PENGELOLA', '00', 'Pemerintah Daerah Contoh', 1),
		unit('u-dinas-a', 'u-pemda', 'PENGGUNA', '00.01', 'Dinas Contoh A', 2),
		unit('u-kuasa-a', 'u-dinas-a', 'KUASA_PENGGUNA', '00.01.01', 'UPT Contoh A', 3),
		unit('u-dinas-b', 'u-pemda', 'PENGGUNA', '00.02', 'Dinas Contoh B', 4),
		unit('u-kuasa-b', 'u-dinas-b', 'KUASA_PENGGUNA', '00.02.01', 'UPT Contoh B', 5)
	];
	hasil[1].bidangKode = '1.01';
	hasil[3].bidangKode = '1.02';
	return hasil;
}

function peranContoh(): Skema['Peran'][] {
	const semuaBaca: Skema['Hak'][] = [
		'pengguna:baca',
		'unit:baca',
		'kodefikasi:baca',
		'barang:baca',
		'transaksi:baca',
		'opname:baca',
		'laporan:baca',
		'audit:baca',
		'tutupbuku:baca'
	];
	const pengurusUnit: Skema['Hak'][] = [
		'unit:baca',
		'kodefikasi:baca',
		'barang:baca',
		'barang:kelola',
		'transaksi:baca',
		'transaksi:buat',
		'transaksi:batalkan',
		'opname:baca',
		'opname:kelola',
		'laporan:baca',
		'laporan:ekspor',
		'tutupbuku:baca',
		'tutupbuku:ajukan'
	];
	const peran = (kode: string, nama: string, hak: Skema['Hak'][]): Skema['Peran'] => ({
		id: `r-${kode.toLowerCase()}`,
		kode,
		nama,
		hak
	});

	return [
		peran('ADMINISTRATOR', 'Administrator', [
			'pengguna:baca',
			'pengguna:kelola',
			'peran:kelola',
			'unit:baca',
			'unit:kelola',
			'kodefikasi:baca',
			'kodefikasi:kelola',
			'barang:baca',
			'barang:kelola',
			'audit:baca',
			'pengaturan:kelola'
		]),
		peran('PENGURUS_PENGELOLA', 'Pengurus Barang Pengelola', [
			...semuaBaca,
			'periode:kelola',
			'laporan:ekspor',
			'tutupbuku:sahkan'
		]),
		peran('PENGURUS_PENGGUNA', 'Pengurus Barang Pengguna', pengurusUnit),
		peran('PENGURUS_PEMBANTU', 'Pengurus Barang Pembantu', pengurusUnit),
		peran('PIMPINAN', 'Pimpinan', [
			'unit:baca',
			'barang:baca',
			'transaksi:baca',
			'opname:baca',
			'laporan:baca',
			'laporan:ekspor',
			'tutupbuku:baca',
			'tutupbuku:setujui'
		]),
		peran('AUDITOR', 'Auditor', [...semuaBaca, 'laporan:ekspor'])
	];
}

function penggunaContoh(unit: Skema['Unit'][]): AkunMock[] {
	const akun = (
		nomor: number,
		singkat: string,
		nama: string,
		kode: string,
		unitId: string
	): AkunMock => {
		const unitNama = unit.find((u) => u.id === unitId)!.nama;
		return {
			id: `p-${singkat}`,
			nama,
			nip: nip(nomor),
			email: `${singkat}@contoh.test`,
			unitId,
			unitNama,
			status: 'AKTIF',
			peran: [{ kode, unitId, unitNama }],
			password: PASSWORD_CONTOH,
			wajibGantiPassword: false
		};
	};

	return [
		akun(1, 'admin', 'Contoh Administrator', 'ADMINISTRATOR', 'u-pemda'),
		akun(2, 'pengelola', 'Contoh Pengurus Pengelola', 'PENGURUS_PENGELOLA', 'u-pemda'),
		akun(3, 'pengguna', 'Contoh Pengurus Pengguna', 'PENGURUS_PENGGUNA', 'u-dinas-a'),
		akun(4, 'pembantu', 'Contoh Pengurus Pembantu', 'PENGURUS_PEMBANTU', 'u-kuasa-a'),
		akun(5, 'pimpinan', 'Contoh Pimpinan', 'PIMPINAN', 'u-dinas-a'),
		akun(6, 'auditor', 'Contoh Auditor', 'AUDITOR', 'u-pemda')
	];
}

/** Kode dan nama untuk contoh saja, bukan salinan daftar resmi Permendagri 108/2016. */
function kodeBarangContoh(): DataMock['kodeBarang'] {
	const daftar = [
		['1', 'Aset'],
		['1.1', 'Aset Lancar'],
		['1.1.7', 'Persediaan'],
		['1.1.7.01', 'Barang Pakai Habis'],
		['1.1.7.01.03', 'Alat dan Bahan Kegiatan Kantor'],
		['1.1.7.01.03.01', 'Alat Tulis Kantor'],
		['1.1.7.01.03.01.001', 'Alat Tulis'],
		['1.1.7.01.03.01.002', 'Map'],
		['1.1.7.01.03.02', 'Kertas dan Cover'],
		['1.1.7.01.03.02.001', 'Kertas HVS'],
		['1.1.7.01.03.06', 'Bahan Komputer'],
		['1.1.7.01.03.06.001', 'Tinta Printer']
	];

	return daftar.map(([kode, nama]) => {
		const segmen = kode.split('.');
		return {
			id: `kb-${kode}`,
			parentId: segmen.length === 1 ? null : `kb-${segmen.slice(0, -1).join('.')}`,
			level: segmen.length,
			kode,
			nama,
			aktif: true
		};
	});
}

function barangContoh(): DataMock['barang'] {
	const barang = (
		id: string,
		kode: string,
		nama: string,
		satuanDasar: string,
		satuan: Skema['Satuan'][] = []
	): DataMock['barang'][number] => ({
		id,
		kodeBarangId: `kb-${kode}`,
		kode,
		nusp: '0001',
		nama,
		satuanDasar,
		satuan
	});

	return [
		barang('b-hvs', '1.1.7.01.03.02.001', 'Kertas HVS A4 70 gram', 'rim', [
			{ satuan: 'box', faktor: '5.00' }
		]),
		barang('b-tinta', '1.1.7.01.03.06.001', 'Tinta printer hitam', 'botol'),
		barang('b-map', '1.1.7.01.03.01.002', 'Map folder plastik', 'buah'),
		barang('b-pulpen', '1.1.7.01.03.01.001', 'Pulpen', 'pcs', [{ satuan: 'box', faktor: '12.00' }])
	];
}

const NAMA_SATUAN = [
	...['batang', 'botol', 'box', 'buah', 'buku', 'dus', 'ikat', 'kaleng', 'karung', 'keping', 'kg'],
	...['kotak', 'lembar', 'liter', 'lusin', 'pak', 'palet', 'pcs', 'rim', 'rol', 'set', 'strip'],
	...['unit', 'zak']
];

const satuanContoh = (): Skema['SatuanBarang'][] =>
	NAMA_SATUAN.map((nama) => ({ id: `s-${nama}`, nama, aktif: true }));

export const identitasBawaan = (): Skema['Identitas'] => ({
	namaAplikasi: 'SIMDIA',
	keterangan:
		'Sistem informasi persediaan barang pakai habis: penerimaan, pengeluaran, stock opname, tutup buku, dan laporan menurut Permendagri 47/2021.',
	provinsi: 'Provinsi Contoh',
	kabupatenKota: 'Kabupaten Contoh',
	tempat: 'Kota Contoh',
	logoSitus: null,
	logoLaporan: null,
	latarMasuk: null
});

function contoh(): DataMock {
	const unit = unitContoh();
	return {
		unit,
		pengguna: penggunaContoh(unit),
		peran: peranContoh(),
		satuan: satuanContoh(),
		kodeBarang: kodeBarangContoh(),
		barang: barangContoh(),
		transaksi: [],
		opname: [],
		periode: [],
		tutupBuku: [],
		pekerjaan: [],
		identitas: identitasBawaan(),
		audit: [],
		sesiPenggunaId: null,
		tokenReset: []
	};
}

// Di Node tidak ada window, jadi data hanya hidup di memori.
const penyimpanan = () => (typeof window === 'undefined' ? undefined : window.localStorage);

/** Salah ketik dari berkas sumber yang sudah terlanjur tersimpan di peramban. */
const EJAAN: Record<string, string> = {
	'Dinas Tanaman Pangan dan Horticultura': 'Dinas Tanaman Pangan dan Hortikultura',
	'Badan Pengelolaan Pajak dan Restribusi Daerah': 'Badan Pengelolaan Pajak dan Retribusi Daerah'
};

/** Data contoh besar tidak muat di localStorage; yang disimpan hanya dokumen yang berbeda. */
const KUNCI_BESAR = 'simdia.mock.besar.v3';
type Simpanan = { acuan: string; data: DataMock; ubahan: DataMock['transaksi'] };

let besar = false;
let acuan = '';
/** Dokumen bawaan data besar, untuk mengenali mana yang berubah. */
let bawaan = new Map<string, string>();
let data: DataMock | undefined;

function muatBesar(): DataMock {
	const tersimpan = penyimpanan()?.getItem(KUNCI_BESAR);
	const simpanan = tersimpan ? (JSON.parse(tersimpan) as Simpanan) : undefined;
	acuan = simpanan?.acuan ?? hariIni();
	const hasil = contohBesar(contoh(), acuan);
	bawaan = new Map(hasil.transaksi.map((t) => [t.id, JSON.stringify(t)]));
	if (!simpanan) return hasil;

	const ubahan = new Map(simpanan.ubahan.map((t) => [t.id, t]));
	return {
		...simpanan.data,
		transaksi: [
			...hasil.transaksi.map((t) => ubahan.get(t.id) ?? t),
			...simpanan.ubahan.filter((t) => !bawaan.has(t.id))
		]
	};
}

/** Hasil hitungan mahal, berlaku selama data belum berubah. */
const ingatan = new Map<string, unknown>();
let dasarIngatan: DataMock['transaksi'] | undefined;
let panjangIngatan = 0;

export const db = {
	/** Dipanggil sebelum permintaan pertama, hanya oleh demo di peramban. */
	pakaiContohBesar() {
		besar = true;
		data = undefined;
	},
	get data(): DataMock {
		if (!data) {
			if (besar) data = muatBesar();
			else {
				const tersimpan = penyimpanan()?.getItem(KUNCI);
				data = tersimpan ? (JSON.parse(tersimpan) as DataMock) : contoh();
			}
			// Data tersimpan lama belum punya master satuan.
			data.satuan ??= satuanContoh();
			data.pekerjaan ??= [];
			for (const u of data.unit) u.nama = EJAAN[u.nama] ?? u.nama;
			for (const p of data.pengguna) if (p.unitNama) p.unitNama = EJAAN[p.unitNama] ?? p.unitNama;
		}
		return data;
	},
	ingat<T>(kunci: string, hitung: () => T): T {
		const transaksi = db.data.transaksi;
		if (transaksi !== dasarIngatan || transaksi.length !== panjangIngatan) {
			ingatan.clear();
			dasarIngatan = transaksi;
			panjangIngatan = transaksi.length;
		}
		if (!ingatan.has(kunci)) ingatan.set(kunci, hitung());
		return ingatan.get(kunci) as T;
	},
	/** Kejadian satu barang dari data tersimpan; jangan diubah. */
	stok(barangId: string): StokBarang {
		const semua = db.ingat('stok', () => kelompokKejadian(db.data.transaksi));
		return semua.get(barangId) ?? { kejadian: [], sumber: new Map() };
	},
	/** Panggil setelah mengubah `db.data`. */
	simpan() {
		ingatan.clear();
		if (!besar) {
			penyimpanan()?.setItem(KUNCI, JSON.stringify(db.data));
			return;
		}
		const { transaksi, ...lain } = db.data;
		const simpanan: Simpanan = {
			acuan,
			data: { ...lain, transaksi: [] },
			ubahan: transaksi.filter((t) => bawaan.get(t.id) !== JSON.stringify(t))
		};
		try {
			penyimpanan()?.setItem(KUNCI_BESAR, JSON.stringify(simpanan));
		} catch (galat) {
			// Perubahannya tetap berlaku sampai halaman dimuat ulang.
			console.warn('Data demo terlalu besar untuk disimpan', galat);
		}
	},
	reset() {
		data = contoh();
		db.simpan();
	}
};

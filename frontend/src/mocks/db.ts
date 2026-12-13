import type { components } from '#lib/api/schema.d.ts';

type Skema = components['schemas'];

export type AkunMock = Skema['Pengguna'] & { password: string; wajibGantiPassword: boolean };

export interface DataMock {
	unit: Skema['Unit'][];
	pengguna: AkunMock[];
	peran: Skema['Peran'][];
	/** `punyaAnak` dihitung saat dibaca, tidak disimpan. */
	kodeBarang: Omit<Skema['KodeBarang'], 'punyaAnak'>[];
	/** `bolehUbah` bergantung pada pemanggil, jadi dihitung saat dibaca. */
	barang: Omit<Skema['Barang'], 'bolehUbah'>[];
	transaksi: Skema['Transaksi'][];
	/** `Idempotency-Key` per pengguna ke id transaksi; tidak ada pada data tersimpan lama. */
	idempoten?: Record<string, string>;
	opname: Skema['Opname'][];
	periode: Skema['Periode'][];
	audit: Skema['Audit'][];
	sesiPenggunaId: string | null;
	tokenReset: { token: string; penggunaId: string; berlakuSampai: number }[];
}

const KUNCI = 'simdia.mock.v4';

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
				nip: nip(100 + nomor)
			},
			{ jabatan: 'Pengurus Barang', nama: `Pengurus Contoh ${nomor}`, nip: nip(200 + nomor) }
		],
		aktif: true
	});

	return [
		unit('u-pemda', null, 'PENGELOLA', '00', 'Pemerintah Daerah Contoh', 1),
		unit('u-dinas-a', 'u-pemda', 'PENGGUNA', '00.01', 'Dinas Contoh A', 2),
		unit('u-kuasa-a', 'u-dinas-a', 'KUASA_PENGGUNA', '00.01.01', 'UPT Contoh A', 3),
		unit('u-dinas-b', 'u-pemda', 'PENGGUNA', '00.02', 'Dinas Contoh B', 4),
		unit('u-kuasa-b', 'u-dinas-b', 'KUASA_PENGGUNA', '00.02.01', 'UPT Contoh B', 5)
	];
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
		'audit:baca'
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
		'laporan:ekspor'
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
			'audit:baca'
		]),
		peran('PENGURUS_PENGELOLA', 'Pengurus Barang Pengelola', [
			...semuaBaca,
			'periode:kelola',
			'laporan:ekspor'
		]),
		peran('PENGURUS_PENGGUNA', 'Pengurus Barang Pengguna', pengurusUnit),
		peran('PENGURUS_PEMBANTU', 'Pengurus Barang Pembantu', pengurusUnit),
		peran('PIMPINAN', 'Pimpinan', [
			'unit:baca',
			'barang:baca',
			'transaksi:baca',
			'opname:baca',
			'laporan:baca',
			'laporan:ekspor'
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
			password: 'Contoh-sandi-123',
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

function contoh(): DataMock {
	const unit = unitContoh();
	return {
		unit,
		pengguna: penggunaContoh(unit),
		peran: peranContoh(),
		kodeBarang: kodeBarangContoh(),
		barang: barangContoh(),
		transaksi: [],
		opname: [],
		periode: [],
		audit: [],
		sesiPenggunaId: null,
		tokenReset: []
	};
}

// Di Node tidak ada window, jadi data hanya hidup di memori.
const penyimpanan = () => (typeof window === 'undefined' ? undefined : window.localStorage);

let data: DataMock | undefined;

export const db = {
	get data(): DataMock {
		if (!data) {
			const tersimpan = penyimpanan()?.getItem(KUNCI);
			data = tersimpan ? (JSON.parse(tersimpan) as DataMock) : contoh();
		}
		return data;
	},
	/** Panggil setelah mengubah `db.data`. */
	simpan() {
		penyimpanan()?.setItem(KUNCI, JSON.stringify(db.data));
	},
	reset() {
		data = contoh();
		db.simpan();
	}
};

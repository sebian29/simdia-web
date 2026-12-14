/**
 * Data contoh besar untuk demo: sekitar 100.000 baris (unit kerja, kodefikasi, barang, dokumen, dan
 * baris barang). Acaknya berbenih tetap, jadi tanggal acuan yang sama menghasilkan data yang sama.
 * Semua nama, kode, dan harga karangan untuk demo.
 */
import { dariSen } from '../lib/angka.ts';
import type { components } from '../lib/api/schema.d.ts';
import type { DataMock } from './db.ts';
import { nilaiBarang } from './penilaian.ts';
import { idAsal, kelompokKejadian, sisaLapisan } from './stok.ts';

type Skema = components['schemas'];
type Transaksi = Skema['Transaksi'];
type Item = Skema['TransaksiItem'];
type Barang = DataMock['barang'][number];

const JUMLAH_DOKUMEN = 32_500;
const UNIT_PER_DINAS = 4;

const DINAS = [
	'Dinas Pendidikan',
	'Dinas Kesehatan',
	'Dinas Pekerjaan Umum',
	'Dinas Perumahan Rakyat',
	'Dinas Sosial',
	'Dinas Tenaga Kerja',
	'Dinas Pemberdayaan Perempuan',
	'Dinas Ketahanan Pangan',
	'Dinas Lingkungan Hidup',
	'Dinas Kependudukan',
	'Dinas Pemberdayaan Desa',
	'Dinas Pengendalian Penduduk',
	'Dinas Perhubungan',
	'Dinas Komunikasi',
	'Dinas Koperasi',
	'Dinas Penanaman Modal',
	'Dinas Pemuda dan Olahraga',
	'Dinas Kebudayaan',
	'Dinas Perpustakaan',
	'Dinas Kearsipan',
	'Dinas Perikanan',
	'Dinas Pariwisata',
	'Dinas Pertanian',
	'Dinas Perdagangan',
	'Dinas Perindustrian',
	'Sekretariat Daerah',
	'Sekretariat DPRD',
	'Inspektorat',
	'Badan Perencanaan',
	'Badan Keuangan',
	'Badan Kepegawaian',
	'Badan Penelitian',
	'Badan Penanggulangan Bencana',
	'Satuan Polisi Pamong Praja',
	'Kecamatan Utara',
	'Kecamatan Selatan',
	'Kecamatan Timur',
	'Kecamatan Barat'
];

/** [satuan dasar, satuan kemasan, isi kemasan, harga dasar rupiah] */
type Jenis = [nama: string, satuan: string, kemasan: string, isi: number, harga: number];
type Kelompok = [kode: string, nama: string, varian: string[], jenis: Jenis[]];

const WARNA = ['hitam', 'biru', 'merah', 'hijau', 'kuning', 'putih', 'abu-abu', 'cokelat'];
const UKURAN = ['kecil', 'sedang', 'besar', 'jumbo', 'ekonomis', 'standar', 'premium', 'isi ulang'];

/** Kelompok tingkat 5; tiap jenis menjadi satu simpul tingkat 7. */
const INDUK: [kode: string, nama: string][] = [
	['1.1.7.01.01', 'Bahan'],
	['1.1.7.01.02', 'Suku Cadang'],
	['1.1.7.01.04', 'Obat-obatan'],
	['1.1.7.01.05', 'Perlengkapan Kegiatan']
];

const KELOMPOK: Kelompok[] = [
	[
		'1.1.7.01.03.01',
		'Alat Tulis Kantor',
		WARNA,
		[
			['Pulpen', 'pcs', 'box', 12, 3000],
			['Pensil', 'pcs', 'box', 12, 2000],
			['Spidol', 'pcs', 'box', 12, 8000],
			['Stabilo', 'pcs', 'box', 10, 9000],
			['Map', 'buah', 'pak', 50, 2500],
			['Ordner', 'buah', 'dus', 12, 22000],
			['Binder clip', 'box', 'dus', 12, 6000],
			['Buku agenda', 'buah', 'pak', 10, 18000],
			['Lakban', 'rol', 'dus', 24, 12000],
			['Stempel', 'buah', 'pak', 10, 25000],
			['Penghapus', 'buah', 'box', 24, 2500],
			['Penggaris', 'buah', 'pak', 12, 4000]
		]
	],
	[
		'1.1.7.01.03.02',
		'Kertas dan Cover',
		WARNA,
		[
			['Kertas HVS A4', 'rim', 'box', 5, 52000],
			['Kertas HVS F4', 'rim', 'box', 5, 58000],
			['Kertas karton', 'lembar', 'pak', 100, 3000],
			['Amplop', 'box', 'dus', 10, 24000],
			['Sampul jilid', 'lembar', 'pak', 100, 800],
			['Kertas foto', 'pak', 'dus', 20, 35000],
			['Kertas stiker', 'pak', 'dus', 20, 28000],
			['Kuitansi', 'buku', 'pak', 10, 7000]
		]
	],
	[
		'1.1.7.01.03.03',
		'Bahan Cetak',
		UKURAN,
		[
			['Blanko surat', 'rim', 'box', 5, 75000],
			['Formulir', 'rim', 'box', 5, 70000],
			['Spanduk', 'lembar', 'pak', 5, 90000],
			['Brosur', 'pak', 'dus', 10, 120000],
			['Buku register', 'buah', 'pak', 10, 30000],
			['Kalender', 'buah', 'dus', 50, 15000]
		]
	],
	[
		'1.1.7.01.03.04',
		'Benda Pos',
		UKURAN,
		[
			['Meterai tempel', 'lembar', 'pak', 50, 10000],
			['Perangko', 'lembar', 'pak', 100, 5000]
		]
	],
	[
		'1.1.7.01.03.06',
		'Bahan Komputer',
		WARNA,
		[
			['Tinta printer', 'botol', 'dus', 12, 95000],
			['Toner', 'buah', 'dus', 6, 650000],
			['Pita printer', 'buah', 'box', 10, 45000],
			['Flashdisk', 'buah', 'box', 10, 80000],
			['Mouse', 'buah', 'dus', 20, 70000],
			['Keyboard', 'buah', 'dus', 10, 150000],
			['Kabel data', 'buah', 'pak', 10, 30000],
			['Keping DVD', 'keping', 'pak', 50, 4000]
		]
	],
	[
		'1.1.7.01.03.07',
		'Perabot Kantor Habis Pakai',
		UKURAN,
		[
			['Sapu', 'buah', 'ikat', 10, 18000],
			['Alat pel', 'buah', 'pak', 6, 45000],
			['Pembersih lantai', 'botol', 'dus', 12, 17000],
			['Sabun cuci tangan', 'botol', 'dus', 12, 21000],
			['Tisu', 'pak', 'dus', 24, 11000],
			['Kantong sampah', 'pak', 'dus', 20, 16000],
			['Pengharum ruangan', 'kaleng', 'dus', 24, 28000],
			['Sikat', 'buah', 'pak', 12, 9000]
		]
	],
	[
		'1.1.7.01.03.08',
		'Alat Listrik',
		UKURAN,
		[
			['Lampu LED', 'buah', 'dus', 20, 35000],
			['Kabel listrik', 'rol', 'dus', 4, 180000],
			['Stop kontak', 'buah', 'box', 12, 25000],
			['Sakelar', 'buah', 'box', 12, 18000],
			['Baterai', 'buah', 'pak', 24, 7000],
			['Fitting lampu', 'buah', 'box', 24, 8000]
		]
	],
	[
		'1.1.7.01.01.01',
		'Bahan Bangunan dan Konstruksi',
		UKURAN,
		[
			['Semen', 'zak', 'palet', 40, 65000],
			['Cat tembok', 'kaleng', 'dus', 6, 110000],
			['Paku', 'kg', 'dus', 20, 22000],
			['Pipa PVC', 'batang', 'ikat', 10, 48000],
			['Kuas', 'buah', 'box', 12, 14000],
			['Keramik', 'dus', 'palet', 30, 70000]
		]
	],
	[
		'1.1.7.01.02.01',
		'Suku Cadang Kendaraan',
		UKURAN,
		[
			['Ban luar', 'buah', 'set', 4, 650000],
			['Oli mesin', 'botol', 'dus', 12, 68000],
			['Aki', 'buah', 'dus', 2, 850000],
			['Busi', 'buah', 'box', 10, 25000],
			['Kampas rem', 'set', 'dus', 10, 140000],
			['Saringan oli', 'buah', 'box', 10, 45000]
		]
	],
	[
		'1.1.7.01.04.01',
		'Obat dan Alat Kesehatan Habis Pakai',
		UKURAN,
		[
			['Masker medis', 'box', 'dus', 40, 30000],
			['Sarung tangan medis', 'box', 'dus', 20, 65000],
			['Antiseptik', 'botol', 'dus', 24, 27000],
			['Perban', 'rol', 'box', 12, 8000],
			['Kapas', 'pak', 'dus', 24, 12000],
			['Plester', 'box', 'dus', 20, 15000],
			['Vitamin', 'strip', 'box', 10, 9000]
		]
	],
	[
		'1.1.7.01.05.01',
		'Konsumsi dan Perlengkapan Acara',
		UKURAN,
		[
			['Air mineral', 'dus', 'palet', 40, 24000],
			['Kopi', 'pak', 'dus', 20, 18000],
			['Teh', 'kotak', 'dus', 24, 8000],
			['Gula', 'kg', 'karung', 50, 17000],
			['Gelas kertas', 'pak', 'dus', 20, 13000],
			['Piring kertas', 'pak', 'dus', 20, 19000]
		]
	]
];

/** Pembangkit bilangan acak mulberry32: berbenih, supaya datanya berulang sama. */
function acak(benih: number) {
	return () => {
		benih = (benih + 0x6d2b79f5) | 0;
		let t = Math.imul(benih ^ (benih >>> 15), 1 | benih);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const dua = (n: number) => String(n).padStart(2, '0');
const tiga = (n: number) => String(n).padStart(3, '0');
const nip = (n: number) => String(n).padStart(18, '0');

function unitTambahan(ada: Skema['Unit'][]): Skema['Unit'][] {
	const hasil = [...ada];
	let nomor = ada.length;
	const unit = (
		id: string,
		parentId: string,
		jenis: Skema['JenisUnit'],
		kodeLokasi: string,
		nama: string
	) => {
		nomor++;
		hasil.push({
			id,
			parentId,
			jenis,
			kodeLokasi,
			nama,
			punyaGudang: true,
			pejabat: [
				{
					jabatan: 'Pengguna Barang',
					nama: `Pejabat Contoh ${nomor}`,
					nip: nip(1000 + nomor),
					pangkat: 'Pembina (IV/a)'
				},
				{
					jabatan: 'Pengurus Barang',
					nama: `Pengurus Contoh ${nomor}`,
					nip: nip(2000 + nomor),
					pangkat: 'Penata (III/c)'
				}
			],
			aktif: true
		});
	};

	// Dinas A dan B sudah ada beserta satu UPT masing-masing.
	for (const [induk, kode, huruf] of [
		['u-dinas-a', '00.01', 'A'],
		['u-dinas-b', '00.02', 'B']
	]) {
		for (let n = 2; n <= UNIT_PER_DINAS; n++) {
			unit(
				`${induk}-${n}`,
				induk,
				'KUASA_PENGGUNA',
				`${kode}.${dua(n)}`,
				`UPT Contoh ${huruf}${n}`
			);
		}
	}
	DINAS.forEach((nama, i) => {
		const kode = `00.${dua(i + 3)}`;
		const id = `u-opd-${i + 3}`;
		unit(id, 'u-pemda', 'PENGGUNA', kode, `${nama} Contoh`);
		for (let n = 1; n <= UNIT_PER_DINAS; n++) {
			unit(`${id}-${n}`, id, 'KUASA_PENGGUNA', `${kode}.${dua(n)}`, `UPT ${n} ${nama} Contoh`);
		}
	});
	return hasil;
}

function katalog(dasar: DataMock) {
	const kodeBarang = [...dasar.kodeBarang];
	const barang: Barang[] = [...dasar.barang];
	const harga = new Map<string, number>([
		['b-hvs', 52000],
		['b-tinta', 95000],
		['b-map', 2500],
		['b-pulpen', 3000]
	]);
	const ada = new Set(kodeBarang.map((k) => k.kode));
	const simpul = (kode: string, nama: string) => {
		if (ada.has(kode)) return;
		ada.add(kode);
		const segmen = kode.split('.');
		kodeBarang.push({
			id: `kb-${kode}`,
			parentId: `kb-${segmen.slice(0, -1).join('.')}`,
			level: segmen.length,
			kode,
			nama,
			aktif: true
		});
	};

	for (const [kode, nama] of INDUK) simpul(kode, nama);
	for (const [kode, nama, varian, daftar] of KELOMPOK) {
		simpul(kode, nama);
		// Nomor urut simpul tingkat 7 melewati yang sudah dipakai data dasar.
		let urut = 0;
		for (const [jenis, satuan, kemasan, isi, hargaDasar] of daftar) {
			let kodeJenis = kodeBarang.find(
				(k) => k.parentId === `kb-${kode}` && k.nama === jenis
			)?.kode;
			while (!kodeJenis) {
				const calon = `${kode}.${tiga(++urut)}`;
				if (ada.has(calon)) continue;
				simpul(calon, jenis);
				kodeJenis = calon;
			}
			let nusp = barang.filter((b) => b.kode === kodeJenis).length;
			varian.forEach((v, i) => {
				// Nama yang sudah ada di data dasar tidak dibuat lagi.
				if (barang.some((b) => b.nama === `${jenis} ${v}`)) return;
				const id = `b-${kodeJenis}-${i}`;
				barang.push({
					id,
					kodeBarangId: `kb-${kodeJenis}`,
					kode: kodeJenis,
					nusp: String(++nusp).padStart(4, '0'),
					nama: `${jenis} ${v}`,
					satuanDasar: satuan,
					satuan: [{ satuan: kemasan, faktor: `${isi}.00` }]
				});
				harga.set(id, hargaDasar + Math.round((hargaDasar * i) / 20 / 100) * 100);
			});
		}
	}
	return { kodeBarang, barang, harga };
}

/** Menilai seluruh baris keluar dengan mesin FIFO yang sama dengan pencatatan biasa. */
function nilai(transaksi: Transaksi[]) {
	for (const { kejadian, sumber } of kelompokKejadian(transaksi).values()) {
		for (const a of nilaiBarang(kejadian).alokasi) {
			const { item } = sumber.get(a.kejadianId)!;
			const asal = sumber.get(idAsal(a.lapisanId))!.transaksi;
			item.alokasi.push({
				lapisanDokumen: asal.nomorDokumen,
				tanggalBeli: asal.tanggal,
				qtyDasar: dariSen(a.qty),
				nilai: dariSen(a.nilai)
			});
		}
	}
	for (const t of transaksi) {
		let total = 0;
		for (const i of t.item) {
			if (i.alokasi.length) {
				const sen = i.alokasi.reduce((s, a) => s + Math.round(Number(a.nilai) * 100), 0);
				i.nilai = i.nilaiHarga = dariSen(sen);
			}
			total += Math.round(Number(i.nilai) * 100);
		}
		t.total = dariSen(total);
	}
}

/** Unit akun demo: tahun lalunya sudah diopname dan ditutup, supaya tutup buku bisa dicoba. */
const UNIT_SIAP_TUTUP = ['u-dinas-a', 'u-kuasa-a'];

function semesterTertutup(transaksi: Transaksi[], perId: Map<string, Barang>, tahun: number) {
	const semua = [...kelompokKejadian(transaksi)];
	const opname: Skema['Opname'][] = [];
	const periode: Skema['Periode'][] = [];
	for (const unitId of UNIT_SIAP_TUTUP) {
		for (const semester of [1, 2] as const) {
			const tanggal = `${tahun}-${semester === 1 ? '06-30' : '12-31'}`;
			const item = semua.flatMap(([barangId, { kejadian }]) => {
				const sisa = sisaLapisan(kejadian, (t) => t <= tanggal)
					.filter((s) => s.unitId === unitId)
					.reduce((a, s) => a + s.qty, 0);
				if (!sisa) return [];
				const b = perId.get(barangId)!;
				const qty = dariSen(sisa);
				return [
					{
						barangId,
						barangNama: b.nama,
						satuanDasar: b.satuanDasar,
						qtyBuku: qty,
						qtyFisik: qty
					}
				];
			});
			opname.push({
				id: `op-s-${unitId}-${semester}`,
				unitId,
				tahun,
				semester,
				tanggal,
				nomorBa: `BA-${tahun}-${semester}/${unitId.slice(2)}`,
				status: 'SAH',
				item
			});
			periode.push({
				unitId,
				tahun,
				semester,
				status: 'TERTUTUP',
				ditutupPada: `${tahun + (semester === 2 ? 1 : 0)}-${semester === 1 ? '07' : '01'}-05T03:00:00.000Z`
			});
		}
	}
	return { opname, periode };
}

/** `acuan` adalah tanggal terakhir yang boleh dipakai dokumen (YYYY-MM-DD). */
export function contohBesar(dasar: DataMock, acuan: string): DataMock {
	const r = acak(47);
	const antara = (dari: number, sampai: number) => dari + Math.floor(r() * (sampai - dari + 1));
	const pilih = <T>(daftar: T[]) => daftar[Math.floor(r() * daftar.length)];

	const unit = unitTambahan(dasar.unit);
	const { kodeBarang, barang, harga } = katalog(dasar);
	const perId = new Map(barang.map((b) => [b.id, b]));

	const pelaku = unit.filter((u) => u.parentId !== null);
	// Unit milik akun demo diberi porsi lebih supaya layarnya terisi.
	const bobot = (id: string) => (id === 'u-dinas-a' ? 8 : id === 'u-kuasa-a' ? 5 : 1);
	const antrean = pelaku.flatMap((u) => Array<Skema['Unit']>(bobot(u.id)).fill(u));

	const keranjang = new Map(
		pelaku.map((u) => {
			const isi = new Set(dasar.barang.map((b) => b.id));
			while (isi.size < 30) isi.add(pilih(barang).id);
			return [u.id, [...isi]];
		})
	);
	/** Sisa jumlah per unit dan barang, supaya pengeluaran tidak pernah melebihi stok. */
	const stok = new Map(pelaku.map((u) => [u.id, new Map<string, number>()]));
	const sudahAwal = new Set<string>();

	const mulai = Date.UTC(Number(acuan.slice(0, 4)) - 1, 0, 1);
	const hari = Math.floor((Date.parse(`${acuan}T00:00:00Z`) - mulai) / 86_400_000) + 1;

	const transaksi: Transaksi[] = [];
	const nomor = new Map<string, number>();
	let baris = 0;

	const item = (barangId: string, qty: number, hargaSatuan?: number): Item => {
		const b = perId.get(barangId)!;
		const nilaiSen = hargaSatuan === undefined ? 0 : qty * hargaSatuan * 100;
		return {
			id: `ti-s-${++baris}`,
			barangId,
			satuan: b.satuanDasar,
			qty: `${qty}.00`,
			...(hargaSatuan === undefined ? {} : { hargaSatuan: `${hargaSatuan}.00` }),
			barangNama: b.nama,
			satuanDasar: b.satuanDasar,
			faktor: '1.00',
			qtyDasar: `${qty}.00`,
			nilaiHarga: dariSen(nilaiSen),
			biayaDibagi: '0.00',
			nilai: dariSen(nilaiSen),
			alokasi: []
		};
	};

	/** Harga naik turun sekitar harga dasar, dibulatkan ke ratusan. */
	const hargaKini = (id: string) => Math.round((harga.get(id)! * (0.9 + r() * 0.25)) / 100) * 100;

	const tambah = (unitId: string, barangId: string, qty: number) => {
		const milik = stok.get(unitId)!;
		milik.set(barangId, (milik.get(barangId) ?? 0) + qty);
	};

	for (let n = 0; n < JUMLAH_DOKUMEN; n++) {
		const tanggal = new Date(mulai + Math.floor((n * hari) / JUMLAH_DOKUMEN) * 86_400_000)
			.toISOString()
			.slice(0, 10);
		const u = pilih(antrean);
		const milik = stok.get(u.id)!;
		const bersisa = [...milik].filter(([, q]) => q > 0).map(([id]) => id);
		const undian = r();
		let jenis: Skema['JenisTransaksi'] = !sudahAwal.has(u.id)
			? 'SALDO_AWAL'
			: undian < 0.34 || bersisa.length < 3
				? 'PEMBELIAN'
				: undian < 0.94
					? 'PENYALURAN'
					: undian < 0.97
						? 'RUSAK_USANG'
						: 'TRANSFER';

		const anak = pelaku.filter((x) => x.parentId === u.id);
		if (jenis === 'TRANSFER' && !anak.length) jenis = 'PENYALURAN';

		let isi: Item[];
		if (jenis === 'SALDO_AWAL') {
			sudahAwal.add(u.id);
			isi = keranjang.get(u.id)!.map((id) => {
				const qty = antara(20, 80);
				tambah(u.id, id, qty);
				return item(id, qty, hargaKini(id));
			});
		} else {
			const sumber = jenis === 'PEMBELIAN' ? keranjang.get(u.id)! : bersisa;
			const dipilih = new Set<string>();
			const banyak = Math.min(antara(1, 3), sumber.length);
			while (dipilih.size < banyak) dipilih.add(pilih(sumber));
			isi = [...dipilih].map((id) => {
				if (jenis === 'PEMBELIAN') {
					const qty = antara(5, 45);
					tambah(u.id, id, qty);
					return item(id, qty, hargaKini(id));
				}
				const qty = antara(1, Math.min(jenis === 'RUSAK_USANG' ? 3 : 25, milik.get(id)!));
				tambah(u.id, id, -qty);
				return item(id, qty);
			});
		}

		const tujuan = jenis === 'TRANSFER' ? pilih(anak) : undefined;
		if (tujuan) for (const i of isi) tambah(tujuan.id, i.barangId, Number(i.qty));

		const awalan = {
			SALDO_AWAL: 'SA',
			PEMBELIAN: 'BELI',
			PENYALURAN: 'SALUR',
			RUSAK_USANG: 'RUSAK',
			TRANSFER: 'TRF'
		}[jenis as 'SALDO_AWAL'];
		const urut = (nomor.get(awalan) ?? 0) + 1;
		nomor.set(awalan, urut);

		transaksi.push({
			id: `t-s-${n}`,
			jenis,
			tanggal,
			unitId: u.id,
			nomorDokumen: `${awalan}-${tanggal.slice(0, 4)}-${String(urut).padStart(5, '0')}`,
			...(tujuan ? { unitTujuanId: tujuan.id } : {}),
			...(jenis === 'PENYALURAN'
				? { penerima: pilih(['Sekretariat', 'Bagian Umum', 'Bagian Keuangan', 'Bidang Program']) }
				: {}),
			...(jenis === 'PEMBELIAN' ? { sumber: `Toko Contoh ${antara(1, 20)}` } : {}),
			status: 'AKTIF',
			alasanBatal: null,
			total: '0.00',
			item: isi,
			biaya: []
		});
	}

	nilai(transaksi);
	const tertutup = semesterTertutup(transaksi, perId, Number(acuan.slice(0, 4)) - 1);
	return { ...dasar, unit, kodeBarang, barang, transaksi, ...tertutup };
}

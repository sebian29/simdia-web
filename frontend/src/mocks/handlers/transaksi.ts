import { http, HttpResponse } from 'msw';
import { bagiBiaya, dariSen, keSen, tulisJumlah } from '#lib/angka.ts';
import type { components } from '#lib/api/schema.d.ts';
import {
	adalahMasuk,
	berbiaya,
	hariIni,
	LABEL_BIAYA,
	LABEL_JENIS,
	nilaiHarga,
	qtyDasar,
	salahTandaBagian,
	totalBiaya
} from '#lib/transaksi.ts';
import { tanggalSah } from '#lib/periode.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db, type AkunMock } from '../db.ts';
import { GalatPenilaian, nilaiBarang, StokKurang } from '../penilaian.ts';
import { galatTertutup, periodeBerubah, periodeDokumen } from '../penjaga.ts';
import { idAsal, kejadianBarang } from '../stok.ts';
import {
	halamanDari,
	periksaHak,
	tidakBerhak,
	tidakDitemukan,
	unitBerlaku,
	unitDiizinkan
} from './akses.ts';
import { catat } from './audit.ts';
import { badan, galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];
type Transaksi = Skema['Transaksi'];
type Item = Skema['TransaksiItem'];
type Salah = Record<string, string | null>;

const UANG = /^\d{1,16}(\.\d{1,2})?$/;
const UANG_BERTANDA = /^-?\d{1,16}(\.\d{1,2})?$/;
const JUMLAH = /^\d{1,12}(\.\d{1,2})?$/;
/** Batas NUMERIC(14,2) dalam seperseratus. */
const MAKS_JUMLAH = 1e14;

const teks = (nilai: unknown) => (typeof nilai === 'string' ? nilai.trim() : '');

const objek = <T>(nilai: unknown) =>
	(typeof nilai === 'object' && nilai !== null ? nilai : {}) as Partial<T>;

/** Desimal dari isian menjadi seperseratus; null bila bentuk atau besarnya tidak sah. */
function desimal(nilai: unknown, pola: RegExp): number | null {
	if (typeof nilai !== 'string' || !pola.test(nilai)) return null;
	try {
		return keSen(nilai);
	} catch (sebab) {
		if (sebab instanceof RangeError) return null;
		throw sebab;
	}
}

const jumlahNilai = (daftar: { nilai: number }[]) => daftar.reduce((a, b) => a + b.nilai, 0);

/**
 * Menulis ulang nilai dan alokasi semua transaksi aktif yang memuat `barangIds`. Mengubah `daftar`,
 * jadi beri salinan: GalatPenilaian bisa dilempar setelah sebagian barang ditulis.
 */
function hitungUlang(daftar: Transaksi[], barangIds: Set<string>) {
	for (const barangId of barangIds) {
		const { kejadian, sumber } = kejadianBarang(daftar, barangId);
		const { alokasi, sisa } = nilaiBarang(kejadian);
		for (const k of kejadian) {
			const { item } = sumber.get(k.id)!;
			if (k.jenis === 'MASUK') {
				if (k.nilai !== undefined) continue;
				// Nilai lapisan turunan = yang sudah diambil ditambah sisanya.
				const lapisan = [...alokasi, ...sisa].filter((b) => b.lapisanId === k.id);
				item.nilaiHarga = item.nilai = dariSen(jumlahNilai(lapisan));
				continue;
			}
			const diambil = alokasi.filter((a) => a.kejadianId === k.id);
			item.alokasi = diambil.map((a) => {
				// Lapisan hasil transfer berujung pada id baris penerimaan asalnya.
				const asal = sumber.get(idAsal(a.lapisanId))!.transaksi;
				return {
					lapisanDokumen: asal.nomorDokumen,
					tanggalBeli: asal.tanggal,
					qtyDasar: dariSen(a.qty),
					nilai: dariSen(a.nilai)
				};
			});
			item.nilaiHarga = item.nilai = dariSen(jumlahNilai(diambil));
		}
	}
	for (const t of daftar) {
		if (t.status !== 'AKTIF') continue;
		t.total = dariSen(t.item.reduce((a, i) => a + keSen(i.nilai), 0));
	}
}

const jumlahDasar = (jumlah: number, item: Item) =>
	`${tulisJumlah(dariSen(jumlah))} ${item.satuanDasar}`;

/** Pengganti nomor dan tanggal dokumen yang tidak boleh dibaca pelaku. */
const DOKUMEN_LAIN = 'dokumen di unit lain';

/** Balasan saat mesin menolak dokumen baru; bisa karena barisnya sendiri atau dokumen lain. */
function galatCatat(sebab: GalatPenilaian, calon: Transaksi[], baru: Transaksi, akun: AkunMock) {
	const transaksi = calon.find((t) => t.item.some((i) => i.id === sebab.kejadianId))!;
	const item = transaksi.item.find((i) => i.id === sebab.kejadianId)!;
	const sendiri = transaksi === baru;
	const baris = baru.item.findIndex((i) =>
		sendiri ? i.id === item.id : i.barangId === item.barangId
	);
	const boleh = sendiri || terlihat(akun)(transaksi);
	const dokumen = boleh ? `dokumen ${transaksi.nomorDokumen} (${transaksi.tanggal})` : DOKUMEN_LAIN;

	if (sebab instanceof StokKurang) {
		const angka = `Tersedia ${jumlahDasar(sebab.tersedia, item)}, diminta ${jumlahDasar(sebab.diminta, item)}.`;
		// Jumlah stok unit di luar cakupan juga tidak disebut.
		const pesan = sendiri
			? `Stok ${item.barangNama} tidak cukup. ${angka}`
			: `Stok ${item.barangNama} akan minus pada ${dokumen}.${boleh ? ` ${angka}` : ''}`;
		return galat(409, sebab.kode, pesan, { [`item[${baris}].qty`]: 'Melebihi stok yang tersedia' });
	}
	if (sebab.kode === 'KOREKSI_MELEBIHI') {
		const pesan = 'Melebihi sisa penyaluran asal yang belum dikembalikan';
		const rinci = `${item.barangNama}: ${pesan}`;
		return galat(422, sebab.kode, sendiri ? rinci : `${rinci} pada ${dokumen}`, {
			[`item[${baris}].qty`]: pesan
		});
	}
	const pesan = `Belum ada penerimaan ${item.barangNama} di unit ini yang harganya bisa dipakai. Isi harga satuan.`;
	return galat(422, sebab.kode, sendiri ? pesan : `${pesan} Terdampak: ${dokumen}.`, {
		[`item[${baris}].hargaSatuan`]: pesan
	});
}

/** Semua dokumen yang gagal dihitung bila `daftar` berlaku, bukan hanya yang pertama. */
function dokumenTerdampak(daftar: Transaksi[], barangIds: Set<string>) {
	const terdampak: { sebab: GalatPenilaian; transaksi: Transaksi; item: Item }[] = [];
	for (const barangId of barangIds) {
		let { kejadian, sumber } = kejadianBarang(daftar, barangId);
		for (;;) {
			try {
				nilaiBarang(kejadian);
				break;
			} catch (sebab) {
				if (!(sebab instanceof GalatPenilaian)) throw sebab;
				terdampak.push({ sebab, ...sumber.get(sebab.kejadianId)! });
				kejadian = kejadian.filter((k) => k.id !== sebab.kejadianId);
			}
		}
	}
	return terdampak;
}

function galatBatal(terdampak: ReturnType<typeof dokumenTerdampak>, akun: AkunMock) {
	const boleh = terlihat(akun);
	const alasan = {
		STOK_KURANG: 'stok menjadi minus',
		KOREKSI_MELEBIHI: 'koreksi tambah kehilangan penyaluran asalnya',
		HARGA_TIDAK_ADA: 'koreksi tambah kehilangan sumber harganya'
	};
	const rincian = new Set(
		terdampak.map(
			({ sebab, transaksi, item }) =>
				`${boleh(transaksi) ? transaksi.nomorDokumen : DOKUMEN_LAIN} (${item.barangNama}: ${alasan[sebab.kode]})`
		)
	);
	const saran = terdampak.some((t) => t.transaksi.opnameId)
		? 'Koreksi hasil stock opname hanya bisa dibatalkan dengan membatalkan opname-nya.'
		: 'Batalkan dokumen itu lebih dulu.';
	const pesan = `Tidak bisa dibatalkan karena dokumen berikut terdampak: ${[...rincian].join(', ')}. ${saran}`;
	return terdampak.some((t) => t.sebab.kode === 'STOK_KURANG')
		? galat(409, 'STOK_KURANG', pesan)
		: galat(422, terdampak[0].sebab.kode, pesan);
}

/** Pesan galat bila unit tujuan tidak bisa menerima. */
function cekTujuan(tujuan: string, asal: string) {
	if (tujuan === asal) return 'Unit tujuan harus berbeda dari unit asal';
	if (!db.data.unit.some((u) => u.id === tujuan)) return 'Unit tujuan tidak ditemukan';
	return unitBerlaku(tujuan) ? null : 'Unit tujuan tidak aktif';
}

/** Dokumen baru dari isian, atau balasan penolakannya. Stok belum diperiksa di sini. */
function susun(
	isi: Partial<Skema['TransaksiInput']>,
	akun: AkunMock,
	hak: Skema['Hak']
): Transaksi | Response {
	const unitId = teks(isi.unitId);
	if (!db.data.unit.some((u) => u.id === unitId)) return tidakSah({ unitId: 'Pilih unit kerja' })!;
	if (!unitDiizinkan(akun, hak).has(unitId)) return tidakBerhak();
	// Cakupan peran di atasnya memuat unit nonaktif, jadi diperiksa terpisah.
	if (!unitBerlaku(unitId)) return tidakSah({ unitId: 'Unit kerja tidak aktif' })!;

	const jenis = isi.jenis!;
	if (!Object.hasOwn(LABEL_JENIS, jenis)) return tidakSah({ jenis: 'Pilih jenis transaksi' })!;

	const tanggal = teks(isi.tanggal);
	const nomorDokumen = teks(isi.nomorDokumen);
	const salah: Salah = {
		tanggal: !tanggalSah(tanggal)
			? 'Tanggal tidak sah'
			: tanggal > hariIni()
				? 'Tanggal tidak boleh sesudah hari ini'
				: null,
		nomorDokumen: cekWajib(nomorDokumen)
	};
	// Keterangan tambahan yang dicetak pada laporan, hanya untuk jenis yang memakainya.
	const sppbNomor = jenis === 'PENYALURAN' ? teks(isi.sppbNomor) : '';
	const sppbTanggal = jenis === 'PENYALURAN' ? teks(isi.sppbTanggal) : '';
	if (sppbTanggal && !tanggalSah(sppbTanggal)) salah.sppbTanggal = 'Tanggal tidak sah';

	const keluar = jenis === 'PENYALURAN' || jenis === 'TRANSFER';
	const unitTujuanId = keluar ? teks(isi.unitTujuanId) : '';
	const penerima = jenis === 'PENYALURAN' ? teks(isi.penerima) : '';
	if (jenis === 'TRANSFER') {
		salah.unitTujuanId = unitTujuanId ? cekTujuan(unitTujuanId, unitId) : 'Pilih unit tujuan';
	} else if (unitTujuanId) {
		salah.unitTujuanId = cekTujuan(unitTujuanId, unitId);
	} else if (jenis === 'PENYALURAN' && !penerima) {
		salah.penerima = 'Isi penerima atau pilih unit tujuan';
	}

	const masuk = adalahMasuk(jenis);
	const isiItem = Array.isArray(isi.item) ? isi.item : [];
	if (!isiItem.length) salah.item = 'Isi paling sedikit satu barang';

	const baris = isiItem.map((mentah, i) => {
		const b = objek<Skema['TransaksiItemInput']>(mentah);
		const jalur = (nama: string) => `item[${i}].${nama}`;
		const barang = db.data.barang.find((x) => x.id === b.barangId);
		const qty = desimal(b.qty, JUMLAH);
		const asalItemId = jenis === 'KOREKSI_TAMBAH' ? teks(b.asalItemId) : '';
		// Harga hanya berarti untuk masuk; koreksi berasal memakai harga penyaluran asalnya.
		const berharga = masuk && !asalItemId && (jenis !== 'KOREKSI_TAMBAH' || b.hargaSatuan !== undefined);
		const harga = berharga ? desimal(b.hargaSatuan, UANG) : null;
		salah[jalur('barangId')] = barang ? null : 'Pilih barang';
		salah[jalur('qty')] = qty ? null : 'Angka lebih dari nol, paling banyak dua desimal';
		if (berharga && harga === null) salah[jalur('hargaSatuan')] = 'Harga tidak sah';
		return { b, barang, qty, harga, asalItemId };
	});

	const isiBiaya = Array.isArray(isi.biaya) ? isi.biaya : [];
	if (!Array.isArray(isi.biaya)) salah.biaya = 'Daftar biaya tidak sah';
	else if (isiBiaya.length && !berbiaya(jenis)) {
		salah.biaya = `${LABEL_JENIS[jenis]} tidak menerima biaya perolehan`;
	}
	const biaya = (berbiaya(jenis) ? isiBiaya : []).map((mentah, i) => {
		const b = objek<Skema['Biaya']>(mentah);
		const nilai = desimal(b.nilai, UANG);
		salah[`biaya[${i}].jenis`] = Object.hasOwn(LABEL_BIAYA, b.jenis ?? '')
			? null
			: 'Pilih jenis biaya';
		salah[`biaya[${i}].nilai`] = nilai === null ? 'Nilai tidak sah' : null;
		return { jenis: b.jenis!, nilai: nilai ?? 0, keterangan: teks(b.keterangan) };
	});

	const ditolak = tidakSah(salah);
	if (ditolak) return ditolak;

	const item: Item[] = [];
	for (const [i, { b, barang, qty, harga, asalItemId }] of baris.entries()) {
		const jalur = (nama: string) => `item[${i}].${nama}`;
		const satuan = teks(b.satuan);
		const faktor =
			satuan === barang!.satuanDasar
				? '1.00'
				: barang!.satuan.find((s) => s.satuan === satuan)?.faktor;
		if (!faktor) {
			const pesan = 'Satuan tidak terdaftar pada barang';
			return galat(422, 'SATUAN_TIDAK_DIKENAL', pesan, { [jalur('satuan')]: pesan });
		}
		const dasar = qtyDasar(qty!, keSen(faktor));
		if (!dasar) {
			return tidakSah({
				[jalur('qty')]: `Jumlah dalam ${barang!.satuanDasar} harus paling banyak dua angka desimal`
			})!;
		}
		if (dasar >= MAKS_JUMLAH) return tidakSah({ [jalur('qty')]: 'Jumlah terlalu besar' })!;
		const nilai = harga === null ? 0 : nilaiHarga(qty!, harga);
		if (nilai === null) return tidakSah({ [jalur('hargaSatuan')]: 'Nilai terlalu besar' })!;
		if (
			asalItemId &&
			!db.data.transaksi.some(
				(t) =>
					t.status === 'AKTIF' &&
					t.jenis === 'PENYALURAN' &&
					t.unitId === unitId &&
					t.tanggal <= tanggal &&
					t.item.some((x) => x.id === asalItemId && x.barangId === barang!.id)
			)
		) {
			return tidakSah({
				[jalur('asalItemId')]:
					'Pilih penyaluran aktif barang ini di unit yang sama, tidak sesudah tanggal koreksi'
			})!;
		}
		item.push({
			id: crypto.randomUUID(),
			barangId: barang!.id,
			satuan,
			qty: dariSen(qty!),
			...(harga === null ? {} : { hargaSatuan: dariSen(harga) }),
			...(asalItemId ? { asalItemId } : {}),
			barangNama: barang!.nama,
			satuanDasar: barang!.satuanDasar,
			faktor,
			qtyDasar: dariSen(dasar),
			nilaiHarga: dariSen(nilai),
			biayaDibagi: '0.00',
			nilai: dariSen(nilai),
			alokasi: []
		});
	}

	if (berbiaya(jenis)) {
		const total = totalBiaya(biaya);
		const harga = item.map((i) => keSen(i.nilaiHarga));
		if (!Number.isSafeInteger(total) || !Number.isSafeInteger(harga.reduce((a, b) => a + b, 0))) {
			return tidakSah({ biaya: 'Nilai terlalu besar' })!;
		}
		let bagian: number[];
		const manual = baris.map((x) => x.b.biayaDibagi);
		if (manual.some((m) => m !== undefined)) {
			const nilai = manual.map((m) => desimal(m, UANG_BERTANDA));
			const kosong = nilai.indexOf(null);
			if (kosong >= 0) {
				return tidakSah({
					[`item[${kosong}].biayaDibagi`]: 'Pembagian manual diisi pada semua baris'
				})!;
			}
			bagian = nilai as number[];
			const berlawanan = bagian.findIndex((b) => salahTandaBagian(b, total));
			if (berlawanan >= 0) {
				return tidakSah({
					[`item[${berlawanan}].biayaDibagi`]: salahTandaBagian(bagian[berlawanan], total)
				})!;
			}
			if (bagian.reduce((a, b) => a + b, 0) !== total) {
				const pesan = 'Pembagian belum sama dengan total biaya';
				return galat(422, 'BIAYA_TIDAK_SAMA', pesan, { biaya: pesan });
			}
		} else bagian = bagiBiaya(harga, total);
		for (const [i, baris] of item.entries()) {
			const nilai = harga[i] + bagian[i];
			if (nilai < 0) {
				return tidakSah({ biaya: 'Potongan membuat nilai barang menjadi negatif' })!;
			}
			if (!Number.isSafeInteger(nilai)) return tidakSah({ biaya: 'Nilai terlalu besar' })!;
			baris.biayaDibagi = dariSen(bagian[i]);
			baris.nilai = dariSen(nilai);
		}
	}
	if (!Number.isSafeInteger(item.reduce((a, i) => a + keSen(i.nilai), 0))) {
		return tidakSah({ item: 'Nilai dokumen terlalu besar' })!;
	}

	const opsional = {
		unitTujuanId,
		penerima,
		sumber: teks(isi.sumber),
		keterangan: teks(isi.keterangan),
		namaDokumen: teks(isi.namaDokumen),
		sppbNomor,
		sppbTanggal,
		statusPenggunaan: jenis === 'RUSAK_USANG' ? teks(isi.statusPenggunaan) : ''
	};
	return {
		id: crypto.randomUUID(),
		jenis,
		tanggal,
		unitId,
		nomorDokumen,
		...Object.fromEntries(Object.entries(opsional).filter(([, nilai]) => nilai)),
		status: 'AKTIF',
		alasanBatal: null,
		total: '0.00',
		item,
		biaya: biaya.map((b) => ({
			jenis: b.jenis,
			nilai: dariSen(b.nilai),
			...(b.keterangan ? { keterangan: b.keterangan } : {})
		}))
	};
}

/**
 * Menyusun dan menghitung dokumen-dokumen baru di atas salinan, tanpa menyimpannya: semuanya lolos,
 * atau balasan penolakan pertama. Pemanggil yang menulis `calon` ke `db.data.transaksi`.
 */
export function susunCatatan(
	isian: Partial<Skema['TransaksiInput']>[],
	akun: AkunMock,
	hak: Skema['Hak']
): Response | { calon: Transaksi[]; baru: Transaksi[] } {
	const lama = db.data.transaksi;
	const calon = structuredClone(lama);
	const baru: Transaksi[] = [];
	const barangIds = new Set<string>();
	for (const isi of isian) {
		const dokumen = susun(isi, akun, hak);
		if (dokumen instanceof Response) return dokumen;
		const tertutup = periodeDokumen(dokumen);
		if (tertutup.length) return galatTertutup(tertutup, akun);
		calon.push(dokumen);
		baru.push(dokumen);
		for (const i of dokumen.item) barangIds.add(i.barangId);
		try {
			hitungUlang(calon, new Set(dokumen.item.map((i) => i.barangId)));
		} catch (sebab) {
			if (sebab instanceof GalatPenilaian) return galatCatat(sebab, calon, dokumen, akun);
			if (sebab instanceof RangeError) return tidakSah({ item: 'Nilai terlalu besar' })!;
			throw sebab;
		}
	}
	const berubah = periodeBerubah(lama, calon, barangIds);
	return berubah.length ? galatTertutup(berubah, akun) : { calon, baru };
}

/**
 * Membatalkan dokumen-dokumen sekaligus di atas salinan, tanpa menyimpannya: semuanya lolos, atau
 * balasan penolakannya. Pemanggil yang menulis `calon` ke `db.data.transaksi`.
 */
export function susunPembatalan(
	ids: Set<string>,
	alasan: string,
	akun: AkunMock
): Response | { calon: Transaksi[]; batal: Transaksi[] } {
	const lama = db.data.transaksi;
	const tertutup = lama.filter((t) => ids.has(t.id)).flatMap(periodeDokumen);
	if (tertutup.length) return galatTertutup(tertutup, akun);

	const calon = structuredClone(lama);
	const batal = calon.filter((t) => ids.has(t.id));
	for (const t of batal) Object.assign(t, { status: 'BATAL', alasanBatal: alasan });
	const barangIds = new Set(batal.flatMap((t) => t.item.map((i) => i.barangId)));
	const terdampak = dokumenTerdampak(calon, barangIds);
	if (terdampak.length) return galatBatal(terdampak, akun);
	hitungUlang(calon, barangIds);
	const berubah = periodeBerubah(lama, calon, barangIds);
	return berubah.length ? galatTertutup(berubah, akun) : { calon, batal };
}

/** Transfer juga terlihat oleh unit tujuan: baginya itu penerimaan internal. */
function terlihat(akun: AkunMock) {
	const cakupan = unitDiizinkan(akun, 'transaksi:baca');
	return (t: Transaksi) =>
		cakupan.has(t.unitId) || (t.jenis === 'TRANSFER' && cakupan.has(t.unitTujuanId!));
}

export const transaksi = [
	http.get('*/api/transaksi', ({ request }) => {
		const akun = periksaHak('transaksi:baca');
		if (akun instanceof Response) return akun;
		const cakupan = [...unitDiizinkan(akun, 'transaksi:baca')].join();
		const baris = db.ingat(`daftar:${cakupan}`, () =>
			db.data.transaksi
				.filter(terlihat(akun))
				.reverse()
				.sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0))
		);
		return halamanDari(request, baris, (t) => [
			t.nomorDokumen,
			LABEL_JENIS[t.jenis],
			t.penerima ?? '',
			t.sumber ?? '',
			...t.item.map((i) => i.barangNama)
		]);
	}),

	http.get('*/api/transaksi/:id', ({ params }) => {
		const akun = periksaHak('transaksi:baca');
		if (akun instanceof Response) return akun;
		const t = db.data.transaksi.find((t) => t.id === params.id);
		return t && terlihat(akun)(t) ? HttpResponse.json(t) : tidakDitemukan();
	}),

	http.post('*/api/transaksi', async ({ request }) => {
		const akun = periksaHak('transaksi:buat');
		if (akun instanceof Response) return akun;
		const isi = objek<Skema['TransaksiInput']>(await badan(request));
		// Tidak ada `await` di bawah ini: dua permintaan berkunci sama tidak bisa sama-sama mencatat.
		const kunci = request.headers.get('Idempotency-Key')?.trim() ?? '';
		if (!kunci || kunci.length > 100) {
			return tidakSah({ 'Idempotency-Key': 'Wajib diisi, paling banyak 100 karakter' })!;
		}
		const slot = JSON.stringify([akun.id, kunci]);
		const tercatat = db.data.transaksi.find((t) => t.id === db.data.idempoten?.[slot]);
		if (tercatat) {
			return unitDiizinkan(akun, 'transaksi:buat').has(tercatat.unitId)
				? HttpResponse.json(tercatat, { status: 201 })
				: tidakBerhak();
		}

		const hasil = susunCatatan([isi], akun, 'transaksi:buat');
		if (hasil instanceof Response) return hasil;
		const {
			calon,
			baru: [baru]
		} = hasil;

		db.data.transaksi = calon;
		(db.data.idempoten ??= {})[slot] = baru.id;
		catat('TRANSAKSI_DIBUAT', 'transaksi', baru.id, null, { ...baru });
		db.simpan();
		return HttpResponse.json(baru, { status: 201 });
	}),

	http.post('*/api/transaksi/:id/batalkan', async ({ params, request }) => {
		const akun = periksaHak('transaksi:batalkan');
		if (akun instanceof Response) return akun;
		const alasan = teks(objek<Skema['AlasanInput']>(await badan(request)).alasan);

		const lama = db.data.transaksi.find((t) => t.id === params.id);
		if (!lama) return tidakDitemukan();
		if (!unitDiizinkan(akun, 'transaksi:batalkan').has(lama.unitId)) return tidakBerhak();
		const salah = tidakSah({ alasan: cekWajib(alasan) });
		if (salah) return salah;
		if (lama.status === 'BATAL') {
			return galat(409, 'SUDAH_BATAL', 'Transaksi sudah dibatalkan');
		}
		if (lama.opnameId) {
			const pesan =
				'Koreksi hasil stock opname tidak bisa dibatalkan sendiri. Batalkan opname-nya, atau buat opname baru.';
			return galat(422, 'KOREKSI_OPNAME', pesan);
		}
		const hasil = susunPembatalan(new Set([lama.id]), alasan, akun);
		if (hasil instanceof Response) return hasil;
		const {
			calon,
			batal: [baru]
		} = hasil;

		db.data.transaksi = calon;
		catat('TRANSAKSI_DIBATALKAN', 'transaksi', baru.id, { ...lama }, { ...baru });
		db.simpan();
		return HttpResponse.json(baru);
	})
];

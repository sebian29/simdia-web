import { http, HttpResponse } from 'msw';
import { dariSen, keSen, tulisJumlah } from '#lib/angka.ts';
import type { components } from '#lib/api/schema.d.ts';
import { NAMA_SEMESTER, rentangSemester, semesterDari, tanggalSah } from '#lib/periode.ts';
import { hariIni } from '#lib/transaksi.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db } from '../db.ts';
import { galatTertutup, periodeTertutup } from '../penjaga.ts';
import { qtyUnit } from '../stok.ts';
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
import { susunCatatan, susunPembatalan } from './transaksi.ts';

type Skema = components['schemas'];
type Opname = Skema['Opname'];
type OpnameItem = Skema['OpnameItem'];

const QTY_FISIK = /^\d{1,12}(\.\d{1,2})?$/;

/** Hanya draf yang boleh diisi dan disahkan. */
const bukanDraf = ({ status }: Opname) =>
	galat(
		409,
		'STATUS_TIDAK_SESUAI',
		`Opname sudah ${status === 'SAH' ? 'disahkan' : 'dibatalkan'} dan tidak bisa diubah`
	);

/** Kelebihan fisik atas buku, seperseratus; 0 atau kurang berarti tidak berlebih. */
const kelebihan = (i: Pick<OpnameItem, 'qtyBuku' | 'qtyFisik'>) =>
	i.qtyFisik === null ? 0 : keSen(i.qtyFisik) - keSen(i.qtyBuku);

const barangUrut = () => [...db.data.barang].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

const akhirSemester = (tanggal: string) => {
	const { tahun, semester } = semesterDari(tanggal);
	return rentangSemester(tahun, semester).sampai;
};

/**
 * Stok buku satu unit pada akhir `tanggal`: semua barang yang pernah bergerak di unit itu sampai
 * tanggal tersebut, termasuk yang habis, ditambah yang bersisa di akhir semester. `lama`
 * mempertahankan hitungan yang sudah diisi; asal kelebihan gugur bila tidak lagi berlebih.
 */
function bukuUnit(unitId: string, tanggal: string, lama: OpnameItem[] = []): OpnameItem[] {
	const sebelumnya = new Map(lama.map((i) => [i.barangId, i]));
	const bergerak = new Set(
		db.data.transaksi
			.filter(
				(t) =>
					t.status === 'AKTIF' &&
					t.tanggal <= tanggal &&
					(t.unitId === unitId || (t.jenis === 'TRANSFER' && t.unitTujuanId === unitId))
			)
			.flatMap((t) => t.item.map((i) => i.barangId))
	);
	return barangUrut()
		.filter(
			(b) =>
				bergerak.has(b.id) ||
				qtyUnit(db.stok(b.id).kejadian, unitId, akhirSemester(tanggal)) > 0
		)
		.map((barang) => {
			const { qtyFisik = null, asalItemId } = sebelumnya.get(barang.id) ?? {};
			const item: OpnameItem = {
				barangId: barang.id,
				barangNama: barang.nama,
				satuanDasar: barang.satuanDasar,
				qtyBuku: dariSen(qtyUnit(db.stok(barang.id).kejadian, unitId, tanggal)),
				qtyFisik
			};
			if (asalItemId && kelebihan(item) > 0) item.asalItemId = asalItemId;
			return item;
		});
}

/** Pesan bila `asalItemId` tidak bisa menjadi asal kelebihan baris ini, atau null. */
function cekAsal(opname: Opname, item: OpnameItem): string | null {
	if (!item.asalItemId) return null;
	if (kelebihan(item) <= 0) return 'Asal hanya untuk baris yang fisiknya melebihi stok buku';
	const asal = db.data.transaksi
		.filter(
			(t) =>
				t.status === 'AKTIF' &&
				t.jenis === 'PENYALURAN' &&
				t.unitId === opname.unitId &&
				t.tanggal <= opname.tanggal
		)
		.flatMap((t) => t.item)
		.find((x) => x.id === item.asalItemId && x.barangId === item.barangId);
	if (!asal) {
		return 'Pilih penyaluran aktif barang ini di unit yang sama, tidak sesudah tanggal opname';
	}
	return keSen(asal.qtyDasar) < kelebihan(item)
		? 'Kelebihan lebih banyak dari yang disalurkan di baris itu'
		: null;
}

/**
 * Alasan sebuah opname sah tidak lagi menggambarkan stok semesternya; kosong bila masih sesuai.
 * Tiap barang yang bersisa di tanggal opname atau akhir semester harus tercantum, dan stok buku di
 * tanggal opname harus sama dengan hitungan fisiknya.
 */
export function opnameUsang(opname: Opname): string[] {
	const { sampai } = rentangSemester(opname.tahun, opname.semester);
	const qty = (barangId: string, tanggal: string) =>
		qtyUnit(db.stok(barangId).kejadian, opname.unitId, tanggal);
	return barangUrut().flatMap((barang) => {
		const buku = qty(barang.id, opname.tanggal);
		const item = opname.item.find((i) => i.barangId === barang.id);
		if (!item) {
			return buku || qty(barang.id, sampai) ? [`${barang.nama} bersisa tetapi tidak tercantum`] : [];
		}
		if (buku === keSen(item.qtyFisik!)) return [];
		return [
			`stok buku ${barang.nama} per tanggal opname sekarang ${tulisJumlah(dariSen(buku))}, ` +
				`hitungan fisiknya ${tulisJumlah(item.qtyFisik!)} ${barang.satuanDasar}`
		];
	});
}

/** Dokumen koreksi untuk barang yang selisihnya searah; kosong bila tidak ada selisih. */
function koreksi(
	opname: Opname,
	nomorBa: string,
	jenis: 'KOREKSI_KURANG' | 'KOREKSI_TAMBAH'
): Skema['TransaksiInput'][] {
	const tanda = jenis === 'KOREKSI_TAMBAH' ? 1 : -1;
	const item = opname.item
		.map((i) => ({ i, selisih: kelebihan(i) * tanda }))
		.filter((x) => x.selisih > 0)
		.map(({ i, selisih }) => ({
			barangId: i.barangId,
			satuan: i.satuanDasar,
			qty: dariSen(selisih),
			asalItemId: i.asalItemId
		}));
	if (!item.length) return [];
	const keterangan = `Stock opname ${NAMA_SEMESTER[opname.semester]} ${opname.tahun}`;
	const { tanggal, unitId } = opname;
	return [{ jenis, tanggal, unitId, nomorDokumen: nomorBa, keterangan, item, biaya: [] }];
}

export const opname = [
	http.get('*/api/opname', ({ request }) => {
		const akun = periksaHak('opname:baca');
		if (akun instanceof Response) return akun;
		const cakupan = unitDiizinkan(akun, 'opname:baca');
		const baris = db.data.opname
			.filter((o) => cakupan.has(o.unitId))
			.reverse()
			.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
		return halamanDari(request, baris, (o) => [
			o.nomorBa ?? '',
			db.data.unit.find((u) => u.id === o.unitId)?.nama ?? '',
			`${NAMA_SEMESTER[o.semester]} ${o.tahun}`
		]);
	}),

	http.get('*/api/opname/:id', ({ params }) => {
		const akun = periksaHak('opname:baca');
		if (akun instanceof Response) return akun;
		const o = db.data.opname.find((o) => o.id === params.id);
		return o && unitDiizinkan(akun, 'opname:baca').has(o.unitId)
			? HttpResponse.json(o)
			: tidakDitemukan();
	}),

	http.post('*/api/opname', async ({ request }) => {
		const akun = periksaHak('opname:kelola');
		if (akun instanceof Response) return akun;
		const isi = ((await badan<Skema['OpnameInput'] | null>(request)) ??
			{}) as Partial<Skema['OpnameInput']>;
		const unitId = typeof isi.unitId === 'string' ? isi.unitId : '';
		const tanggal = typeof isi.tanggal === 'string' ? isi.tanggal : '';
		const { tahun, semester } = isi;

		if (!db.data.unit.some((u) => u.id === unitId)) {
			return tidakSah({ unitId: 'Pilih unit kerja' })!;
		}
		if (!unitDiizinkan(akun, 'opname:kelola').has(unitId)) return tidakBerhak();
		const semesterSah = semester === 1 || semester === 2;
		const tahunSah = Number.isInteger(tahun) && tahun! >= 2000 && tahun! <= 2100;
		let salahTanggal: string | null = null;
		if (!tanggalSah(tanggal)) salahTanggal = 'Tanggal tidak sah';
		else if (tanggal > hariIni()) salahTanggal = 'Tanggal tidak boleh sesudah hari ini';
		else if (semesterSah && tahunSah) {
			const { dari, sampai } = rentangSemester(tahun!, semester);
			if (tanggal < dari || tanggal > sampai) salahTanggal = 'Tanggal di luar semester itu';
		}
		const salah = tidakSah({
			unitId: unitBerlaku(unitId) ? null : 'Unit kerja tidak aktif',
			tahun: tahunSah ? null : 'Tahun tidak sah',
			semester: semesterSah ? null : 'Pilih semester',
			tanggal: salahTanggal
		});
		if (salah) return salah;

		const tertutup = periodeTertutup(unitId, tanggal);
		if (tertutup) return galatTertutup([tertutup], akun);

		const baru: Opname = {
			id: crypto.randomUUID(),
			unitId,
			...semesterDari(tanggal),
			tanggal,
			nomorBa: null,
			status: 'DRAF',
			item: bukuUnit(unitId, tanggal)
		};
		const diganti = db.data.opname.filter(
			(o) =>
				o.status === 'DRAF' &&
				o.unitId === unitId &&
				o.tahun === tahun &&
				o.semester === semester
		);
		db.data.opname = db.data.opname.filter((o) => !diganti.includes(o));
		for (const draf of diganti) {
			catat('OPNAME_DIGANTI', 'opname', draf.id, { ...draf }, { digantiOleh: baru.id });
		}
		db.data.opname.push(baru);
		catat('OPNAME_DIBUAT', 'opname', baru.id, null, { ...baru });
		db.simpan();
		return HttpResponse.json(baru, { status: 201 });
	}),

	http.put('*/api/opname/:id/item', async ({ params, request }) => {
		const akun = periksaHak('opname:kelola');
		if (akun instanceof Response) return akun;
		const isi = (await badan<Skema['OpnameFisikInput'] | null>(request))?.item;

		const lama = db.data.opname.find((o) => o.id === params.id);
		if (!lama) return tidakDitemukan();
		if (!unitDiizinkan(akun, 'opname:kelola').has(lama.unitId)) return tidakBerhak();
		if (lama.status !== 'DRAF') return bukanDraf(lama);
		const tertutup = periodeTertutup(lama.unitId, lama.tanggal);
		if (tertutup) return galatTertutup([tertutup], akun);
		if (!Array.isArray(isi)) return tidakSah({ item: 'Daftar barang tidak sah' })!;

		const item = bukuUnit(lama.unitId, lama.tanggal, lama.item);
		const salah: Record<string, string | null> = {};
		for (const [n, baris] of isi.entries()) {
			const sasaran = item.find((i) => i.barangId === baris?.barangId);
			const qty = baris?.qtyFisik;
			if (!sasaran) {
				salah[`item[${n}].barangId`] = 'Barang tidak ada di opname ini';
				continue;
			}
			if (qty === null) sasaran.qtyFisik = null;
			else if (typeof qty === 'string' && QTY_FISIK.test(qty)) {
				sasaran.qtyFisik = dariSen(keSen(qty));
			} else {
				salah[`item[${n}].qtyFisik`] = 'Angka nol atau lebih, paling banyak dua desimal';
				continue;
			}
			if (typeof baris.asalItemId === 'string' && baris.asalItemId) {
				sasaran.asalItemId = baris.asalItemId;
			} else delete sasaran.asalItemId;
			salah[`item[${n}].asalItemId`] = cekAsal(lama, sasaran);
		}
		const ditolak = tidakSah(salah);
		if (ditolak) return ditolak;

		const sebelum = { ...lama };
		lama.item = item;
		catat('OPNAME_DIISI', 'opname', lama.id, sebelum, { ...lama });
		db.simpan();
		return HttpResponse.json(lama);
	}),

	http.post('*/api/opname/:id/sahkan', async ({ params, request }) => {
		const akun = periksaHak('opname:kelola');
		if (akun instanceof Response) return akun;
		const isi = await badan<Skema['SahkanInput'] | null>(request);
		const mentah = isi?.nomorBa;
		const nomorBa = typeof mentah === 'string' ? mentah.trim() : '';
		// Tidak ada `await` di bawah ini: dua permintaan tidak bisa sama-sama mengesahkan.
		const lama = db.data.opname.find((o) => o.id === params.id);
		if (!lama) return tidakDitemukan();
		if (!unitDiizinkan(akun, 'opname:kelola').has(lama.unitId)) return tidakBerhak();
		if (lama.status !== 'DRAF') return bukanDraf(lama);

		const salah = tidakSah({
			nomorBa: cekWajib(nomorBa),
			...Object.fromEntries(
				lama.item.map((i, n) => [
					`item[${n}].qtyFisik`,
					i.qtyFisik === null ? `Hitungan fisik ${i.barangNama} belum diisi` : null
				])
			)
		});
		if (salah) return salah;
		const tertutup = periodeTertutup(lama.unitId, lama.tanggal);
		if (tertutup) return galatTertutup([tertutup], akun);

		const kini = bukuUnit(lama.unitId, lama.tanggal, lama.item);
		const buku = (daftar: OpnameItem[]) => JSON.stringify(daftar.map((i) => [i.barangId, i.qtyBuku]));
		if (buku(kini) !== buku(lama.item)) {
			return galat(
				409,
				'STATUS_TIDAK_SESUAI',
				'Stok buku berubah sejak hitungan disimpan. Simpan ulang hasil hitung, periksa selisihnya, lalu sahkan.'
			);
		}

		const asalSalah = tidakSah(
			Object.fromEntries(lama.item.map((i, n) => [`item[${n}].asalItemId`, cekAsal(lama, i)]))
		);
		if (asalSalah) return asalSalah;

		const hasil = susunCatatan(
			[...koreksi(lama, nomorBa, 'KOREKSI_KURANG'), ...koreksi(lama, nomorBa, 'KOREKSI_TAMBAH')],
			akun,
			'opname:kelola'
		);
		if (hasil instanceof Response) return hasil;

		const sebelum = { ...lama };
		db.data.transaksi = hasil.calon;
		for (const t of hasil.baru) Object.assign(t, { opnameId: lama.id });
		for (const t of hasil.baru) catat('TRANSAKSI_DIBUAT', 'transaksi', t.id, null, { ...t });
		const bersih = (s: unknown) => (typeof s === 'string' ? s.trim() : '');
		const tempat = bersih(isi?.tempat);
		const nama = bersih(isi?.petugas?.nama);
		Object.assign(lama, {
			status: 'SAH',
			nomorBa,
			...(tempat && { tempat }),
			...(nama && {
				petugas: {
					nama,
					nip: bersih(isi?.petugas?.nip),
					pangkat: bersih(isi?.petugas?.pangkat),
					jabatan: bersih(isi?.petugas?.jabatan)
				}
			})
		});
		catat('OPNAME_DISAHKAN', 'opname', lama.id, sebelum, { ...lama });
		db.simpan();
		return HttpResponse.json(lama);
	}),

	http.post('*/api/opname/:id/batalkan', async ({ params, request }) => {
		const akun = periksaHak('opname:kelola');
		if (akun instanceof Response) return akun;
		const mentah = (await badan<Skema['AlasanInput'] | null>(request))?.alasan;
		const alasan = typeof mentah === 'string' ? mentah.trim() : '';
		const lama = db.data.opname.find((o) => o.id === params.id);
		if (!lama) return tidakDitemukan();
		if (!unitDiizinkan(akun, 'opname:kelola').has(lama.unitId)) return tidakBerhak();
		const salah = tidakSah({ alasan: cekWajib(alasan) });
		if (salah) return salah;
		if (lama.status !== 'SAH') {
			return galat(409, 'STATUS_TIDAK_SESUAI', 'Hanya opname yang sudah disahkan yang bisa dibatalkan');
		}
		// Diperiksa walau opname tanpa selisih, yang tidak punya koreksi untuk diperiksa.
		const tertutup = periodeTertutup(lama.unitId, lama.tanggal);
		if (tertutup) return galatTertutup([tertutup], akun);

		const koreksiAktif = db.data.transaksi.filter(
			(t) => t.opnameId === lama.id && t.status === 'AKTIF'
		);
		const hasil = susunPembatalan(new Set(koreksiAktif.map((t) => t.id)), alasan, akun);
		if (hasil instanceof Response) return hasil;

		const sebelum = { ...lama };
		db.data.transaksi = hasil.calon;
		for (const [n, t] of hasil.batal.entries()) {
			catat('TRANSAKSI_DIBATALKAN', 'transaksi', t.id, { ...koreksiAktif[n] }, { ...t });
		}
		Object.assign(lama, { status: 'BATAL', alasanBatal: alasan });
		catat('OPNAME_DIBATALKAN', 'opname', lama.id, sebelum, { ...lama });
		db.simpan();
		return HttpResponse.json(lama);
	})
];

import { http, HttpResponse } from 'msw';
import { dariSen, keSen } from '#lib/angka.ts';
import type { components } from '#lib/api/schema.d.ts';
import { NAMA_SEMESTER, rentangSemester, semesterDari, tanggalSah } from '#lib/periode.ts';
import { hariIni } from '#lib/transaksi.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db } from '../db.ts';
import { galatTertutup, periodeTertutup } from '../penjaga.ts';
import { kejadianBarang, sisaLapisan } from '../stok.ts';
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
import { susunCatatan } from './transaksi.ts';

type Skema = components['schemas'];
type Opname = Skema['Opname'];
type OpnameItem = Skema['OpnameItem'];

const QTY_FISIK = /^\d{1,12}(\.\d{1,2})?$/;

const sudahSah = () =>
	galat(409, 'STATUS_TIDAK_SESUAI', 'Opname sudah disahkan dan tidak bisa diubah');

/**
 * Stok buku satu unit pada akhir `tanggal`: semua barang yang pernah bergerak di unit itu, termasuk
 * yang habis. `fisik` mempertahankan hitungan yang sudah diisi.
 */
function bukuUnit(unitId: string, tanggal: string, lama: OpnameItem[] = []): OpnameItem[] {
	const fisik = new Map(lama.map((i) => [i.barangId, i.qtyFisik]));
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
	return db.data.barang
		.filter((b) => bergerak.has(b.id))
		.sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
		.map((barang) => {
			const { kejadian } = kejadianBarang(db.data.transaksi, barang.id);
			const qty = sisaLapisan(kejadian, (t) => t <= tanggal)
				.filter((s) => s.unitId === unitId)
				.reduce((a, s) => a + s.qty, 0);
			return {
				barangId: barang.id,
				barangNama: barang.nama,
				satuanDasar: barang.satuanDasar,
				qtyBuku: dariSen(qty),
				qtyFisik: fisik.get(barang.id) ?? null
			};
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
		.map((i) => ({ i, selisih: (keSen(i.qtyFisik!) - keSen(i.qtyBuku)) * tanda }))
		.filter((x) => x.selisih > 0)
		.map(({ i, selisih }) => ({
			barangId: i.barangId,
			satuan: i.satuanDasar,
			qty: dariSen(selisih)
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
		if (tertutup) return galatTertutup(tertutup);
		const draf = db.data.opname.some(
			(o) =>
				o.status === 'DRAF' &&
				o.unitId === unitId &&
				o.tahun === tahun &&
				o.semester === semester
		);
		if (draf) {
			return galat(
				409,
				'STATUS_TIDAK_SESUAI',
				'Masih ada opname draf untuk unit dan semester ini'
			);
		}

		const baru: Opname = {
			id: crypto.randomUUID(),
			unitId,
			...semesterDari(tanggal),
			tanggal,
			nomorBa: null,
			status: 'DRAF',
			item: bukuUnit(unitId, tanggal)
		};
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
		if (lama.status === 'SAH') return sudahSah();
		if (!Array.isArray(isi)) return tidakSah({ item: 'Daftar barang tidak sah' })!;

		const item = bukuUnit(lama.unitId, lama.tanggal, lama.item);
		const salah: Record<string, string | null> = {};
		for (const [n, baris] of isi.entries()) {
			const sasaran = item.find((i) => i.barangId === baris?.barangId);
			const qty = baris?.qtyFisik;
			if (!sasaran) salah[`item[${n}].barangId`] = 'Barang tidak ada di opname ini';
			else if (qty === null) sasaran.qtyFisik = null;
			else if (typeof qty !== 'string' || !QTY_FISIK.test(qty)) {
				salah[`item[${n}].qtyFisik`] = 'Angka nol atau lebih, paling banyak dua desimal';
			} else sasaran.qtyFisik = dariSen(keSen(qty));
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
		const mentah = (await badan<Skema['SahkanInput'] | null>(request))?.nomorBa;
		const nomorBa = typeof mentah === 'string' ? mentah.trim() : '';
		// Tidak ada `await` di bawah ini: dua permintaan tidak bisa sama-sama mengesahkan.
		const lama = db.data.opname.find((o) => o.id === params.id);
		if (!lama) return tidakDitemukan();
		if (!unitDiizinkan(akun, 'opname:kelola').has(lama.unitId)) return tidakBerhak();
		if (lama.status === 'SAH') return sudahSah();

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
		if (tertutup) return galatTertutup(tertutup);

		const kini = bukuUnit(lama.unitId, lama.tanggal, lama.item);
		const buku = (daftar: OpnameItem[]) => JSON.stringify(daftar.map((i) => [i.barangId, i.qtyBuku]));
		if (buku(kini) !== buku(lama.item)) {
			return galat(
				409,
				'STATUS_TIDAK_SESUAI',
				'Stok buku berubah sejak hitungan disimpan. Simpan ulang hasil hitung, periksa selisihnya, lalu sahkan.'
			);
		}

		const hasil = susunCatatan(
			[...koreksi(lama, nomorBa, 'KOREKSI_KURANG'), ...koreksi(lama, nomorBa, 'KOREKSI_TAMBAH')],
			akun,
			'opname:kelola'
		);
		if (hasil instanceof Response) return hasil;

		const sebelum = { ...lama };
		db.data.transaksi = hasil.calon;
		for (const t of hasil.baru) catat('TRANSAKSI_DIBUAT', 'transaksi', t.id, null, { ...t });
		Object.assign(lama, { status: 'SAH', nomorBa });
		catat('OPNAME_DISAHKAN', 'opname', lama.id, sebelum, { ...lama });
		db.simpan();
		return HttpResponse.json(lama);
	})
];

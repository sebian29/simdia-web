/**
 * Tutup buku tahunan per unit, disetujui tiga tahap. Saldo akhirnya disimpan sebagai potret; sesudah
 * disahkan itulah saldo awal tahun berikutnya. Mesin stok sudah membawa lapisan lintas tahun, jadi
 * tidak dibuat dokumen SALDO_AWAL (itu akan menggandakan stok).
 */
import { http, HttpResponse } from 'msw';
import { dariSen } from '#lib/angka.ts';
import type { components } from '#lib/api/schema.d.ts';
import { NAMA_SEMESTER } from '#lib/periode.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db, type AkunMock, type TutupBukuMock } from '../db.ts';
import { periodeUnit } from '../penjaga.ts';
import { idAsal, sisaLapisan } from '../stok.ts';
import { periksaHak, tidakBerhak, tidakDitemukan, unitDiizinkan } from './akses.ts';
import { catat } from './audit.ts';
import { badan, galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];
type Riwayat = Skema['RiwayatTutupBuku'];
type Tindakan = Skema['TutupBuku']['tindakan'][number];

const namaUnit = (id: string) => db.data.unit.find((u) => u.id === id)?.nama ?? id;

export function potretSaldo(unitId: string, tahun: number): Skema['SaldoTutupBuku'][] {
	const akhir = `${tahun}-12-31`;
	return [...db.data.barang]
		.sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
		.flatMap((barang) => {
			const { kejadian, sumber } = db.stok(barang.id);
			const sisa = sisaLapisan(kejadian, (t) => t <= akhir).filter(
				(s) => s.unitId === unitId && s.qty !== 0
			);
			if (!sisa.length) return [];
			return [
				{
					barangId: barang.id,
					barangNama: barang.nama,
					satuanDasar: barang.satuanDasar,
					qty: dariSen(sisa.reduce((a, s) => a + s.qty, 0)),
					nilai: dariSen(sisa.reduce((a, s) => a + s.nilai, 0)),
					lapisan: sisa.map((s) => {
						const { transaksi } = sumber.get(idAsal(s.lapisanId))!;
						return {
							lapisanDokumen: transaksi.nomorDokumen,
							tanggalBeli: transaksi.tanggal,
							qtyDasar: dariSen(s.qty),
							nilai: dariSen(s.nilai)
						};
					})
				}
			];
		});
}

const pengajuan = (unitId: string, tahun: number) =>
	db.data.tutupBuku.find((t) => t.unitId === unitId && t.tahun === tahun);

/** Pengajuan yang mengunci semester tahun itu: sedang berjalan atau sudah disahkan. */
export const bukuTerkunci = (unitId: string, tahun: number) => {
	const ada = pengajuan(unitId, tahun);
	return ada !== undefined && ada.status !== 'DITOLAK';
};

function kurang(unitId: string, tahun: number): string[] {
	const hasil = ([1, 2] as const)
		.filter((s) => periodeUnit(unitId, tahun, s)?.status !== 'TERTUTUP')
		.map((s) => `${NAMA_SEMESTER[s]} ${tahun} belum ditutup`);
	const adaSebelumnya = db.data.transaksi.some(
		(t) =>
			t.status === 'AKTIF' &&
			t.tanggal < `${tahun}-01-01` &&
			(t.unitId === unitId || t.unitTujuanId === unitId)
	);
	if (adaSebelumnya && pengajuan(unitId, tahun - 1)?.status !== 'DISAHKAN') {
		hasil.push(`Tutup buku ${tahun - 1} belum disahkan`);
	}
	return hasil;
}

/** Tindakan yang tersedia bagi akun; pengaju tidak boleh meloloskan pengajuannya sendiri. */
function tindakan(akun: AkunMock, t: TutupBukuMock): Tindakan[] {
	const hak =
		t.status === 'MENUNGGU_PENGGUNA'
			? ('setujui' as const)
			: t.status === 'MENUNGGU_PENGELOLA'
				? ('sahkan' as const)
				: null;
	if (!hak || t.pengajuId === akun.id) return [];
	return unitDiizinkan(akun, `tutupbuku:${hak}`).has(t.unitId) ? [hak, 'tolak'] : [];
}

function tampil(akun: AkunMock, t: TutupBukuMock, denganSaldo = false): Skema['TutupBuku'] {
	const { saldo, pengajuId, ...lain } = t;
	void pengajuId;
	return {
		...lain,
		unitNama: namaUnit(t.unitId),
		tindakan: tindakan(akun, t),
		...(denganSaldo && { saldo })
	};
}

const riwayat = (akun: AkunMock, aksi: Riwayat['aksi'], catatan?: string): Riwayat => ({
	waktu: new Date().toISOString(),
	pelaku: akun.nama,
	aksi,
	...(catatan && { catatan })
});

function ubah(akun: AkunMock, t: TutupBukuMock, status: TutupBukuMock['status'], baris: Riwayat) {
	const sebelum = { status: t.status };
	Object.assign(t, { status, riwayat: [...t.riwayat, baris] });
	catat(`TUTUP_BUKU_${baris.aksi}`, 'tutup-buku', t.id, sebelum, {
		status,
		...(baris.catatan && { alasan: baris.catatan })
	});
	db.simpan();
	return HttpResponse.json(tampil(akun, t));
}

/** Pengajuan dalam cakupan baca akun, atau balasan penolakannya. */
function ambilMilik(id: unknown) {
	const akun = periksaHak('tutupbuku:baca');
	if (akun instanceof Response) return akun;
	const t = db.data.tutupBuku.find((t) => t.id === id);
	if (!t || !unitDiizinkan(akun, 'tutupbuku:baca').has(t.unitId)) return tidakDitemukan();
	return { akun, t };
}

/** Satu langkah persetujuan: status dan hak harus cocok dengan tahapnya. */
function langkah(id: unknown, hak: 'setujui' | 'sahkan') {
	const milik = ambilMilik(id);
	if (milik instanceof Response) return milik;
	const { akun, t } = milik;
	const tahap = hak === 'setujui' ? 'MENUNGGU_PENGGUNA' : 'MENUNGGU_PENGELOLA';
	if (t.status !== tahap) {
		return galat(409, 'STATUS_TIDAK_SESUAI', 'Pengajuan ini tidak sedang menunggu tahap tersebut');
	}
	return tindakan(akun, t).includes(hak) ? milik : tidakBerhak();
}

export const tutupBuku = [
	http.get('*/api/tutup-buku', () => {
		const akun = periksaHak('tutupbuku:baca');
		if (akun instanceof Response) return akun;
		const cakupan = unitDiizinkan(akun, 'tutupbuku:baca');
		return HttpResponse.json(
			db.data.tutupBuku
				.filter((t) => cakupan.has(t.unitId))
				.sort(
					(a, b) =>
						b.tahun - a.tahun || namaUnit(a.unitId).localeCompare(namaUnit(b.unitId), 'id')
				)
				.map((t) => tampil(akun, t))
		);
	}),

	// Harus sebelum `:id`, yang juga cocok dengan "syarat".
	http.get('*/api/tutup-buku/syarat', ({ request }) => {
		const akun = periksaHak('tutupbuku:baca');
		if (akun instanceof Response) return akun;
		const query = new URL(request.url).searchParams;
		const unitId = query.get('unitId') ?? '';
		if (!unitDiizinkan(akun, 'tutupbuku:baca').has(unitId)) return tidakBerhak();
		return HttpResponse.json({ kurang: kurang(unitId, Number(query.get('tahun'))) });
	}),

	http.get('*/api/tutup-buku/:id', ({ params }) => {
		const milik = ambilMilik(params.id);
		if (milik instanceof Response) return milik;
		return HttpResponse.json(tampil(milik.akun, milik.t, true));
	}),

	http.post('*/api/tutup-buku', async ({ request }) => {
		const akun = periksaHak('tutupbuku:ajukan');
		if (akun instanceof Response) return akun;
		const isi = ((await badan<Skema['TutupBukuInput'] | null>(request)) ??
			{}) as Partial<Skema['TutupBukuInput']>;
		const unitId = typeof isi.unitId === 'string' ? isi.unitId : '';
		const tahun = isi.tahun!;
		const salah = tidakSah({
			unitId: db.data.unit.some((u) => u.id === unitId) ? null : 'Pilih unit kerja',
			tahun: Number.isInteger(tahun) && tahun >= 2000 && tahun <= 2100 ? null : 'Tahun tidak sah'
		});
		if (salah) return salah;
		if (!unitDiizinkan(akun, 'tutupbuku:ajukan').has(unitId)) return tidakBerhak();
		if (bukuTerkunci(unitId, tahun)) {
			return galat(409, 'STATUS_TIDAK_SESUAI', `Tutup buku ${tahun} unit ini sudah diajukan`);
		}
		const belum = kurang(unitId, tahun);
		if (belum.length) return galat(422, 'TUTUP_BUKU_BELUM_SIAP', belum.join('; '));

		const saldo = potretSaldo(unitId, tahun);
		const lama = pengajuan(unitId, tahun);
		const t: TutupBukuMock = lama ?? {
			id: crypto.randomUUID(),
			unitId,
			tahun,
			status: 'DITOLAK',
			jumlahBarang: 0,
			nilai: '0.00',
			riwayat: [],
			saldo: [],
			pengajuId: akun.id
		};
		if (!lama) db.data.tutupBuku.push(t);
		Object.assign(t, {
			saldo,
			pengajuId: akun.id,
			jumlahBarang: saldo.length,
			nilai: dariSen(saldo.reduce((a, s) => a + Math.round(Number(s.nilai) * 100), 0))
		});
		const balasan = ubah(akun, t, 'MENUNGGU_PENGGUNA', riwayat(akun, 'DIAJUKAN'));
		return new HttpResponse(balasan.body, { status: 201, headers: balasan.headers });
	}),

	http.post('*/api/tutup-buku/:id/setujui', ({ params }) => {
		const milik = langkah(params.id, 'setujui');
		if (milik instanceof Response) return milik;
		return ubah(milik.akun, milik.t, 'MENUNGGU_PENGELOLA', riwayat(milik.akun, 'DISETUJUI'));
	}),

	http.post('*/api/tutup-buku/:id/sahkan', ({ params }) => {
		const milik = langkah(params.id, 'sahkan');
		if (milik instanceof Response) return milik;
		return ubah(milik.akun, milik.t, 'DISAHKAN', riwayat(milik.akun, 'DISAHKAN'));
	}),

	http.post('*/api/tutup-buku/:id/tolak', async ({ params, request }) => {
		const isi = await badan<Skema['AlasanInput'] | null>(request);
		const milik = ambilMilik(params.id);
		if (milik instanceof Response) return milik;
		const { akun, t } = milik;
		if (t.status !== 'MENUNGGU_PENGGUNA' && t.status !== 'MENUNGGU_PENGELOLA') {
			return galat(409, 'STATUS_TIDAK_SESUAI', 'Pengajuan ini tidak sedang menunggu persetujuan');
		}
		if (!tindakan(akun, t).includes('tolak')) return tidakBerhak();
		const alasan = typeof isi?.alasan === 'string' ? isi.alasan.trim() : '';
		const salah = tidakSah({ alasan: cekWajib(alasan) });
		if (salah) return salah;
		return ubah(akun, t, 'DITOLAK', riwayat(akun, 'DITOLAK', alasan));
	})
];

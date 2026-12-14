import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { NAMA_SEMESTER, rentangSemester } from '#lib/periode.ts';
import { hariIni } from '#lib/transaksi.ts';
import { cekWajib } from '#lib/validasi.ts';
import { db, type AkunMock } from '../db.ts';
import { periodeUnit } from '../penjaga.ts';
import { halamanDari, periksaHak, tidakBerhak, unitDiizinkan } from './akses.ts';
import { catat } from './audit.ts';
import { badan, galat, tidakSah } from './galat.ts';
import { opnameUsang } from './opname.ts';
import { bukuTerkunci } from './tutupBuku.ts';

type Skema = components['schemas'];
type Periode = Skema['Periode'];

const kunci = (p: { unitId: string; tahun: number; semester: number }) =>
	`${p.unitId}:${p.tahun}:${p.semester}`;

/** Isian tutup atau buka yang sudah lolos pemeriksaan, atau balasan penolakannya. */
async function isianPeriode(request: Request, akun: AkunMock) {
	const isi = ((await badan<Skema['BukaPeriodeInput'] | null>(request)) ??
		{}) as Partial<Skema['BukaPeriodeInput']>;
	const unitId = typeof isi.unitId === 'string' ? isi.unitId : '';
	const { tahun, semester } = isi;
	const salah = tidakSah({
		unitId: db.data.unit.some((u) => u.id === unitId) ? null : 'Pilih unit kerja',
		tahun: Number.isInteger(tahun) && tahun! >= 2000 && tahun! <= 2100 ? null : 'Tahun tidak sah',
		semester: semester === 1 || semester === 2 ? null : 'Pilih semester'
	});
	if (salah) return salah;
	if (!unitDiizinkan(akun, 'periode:kelola').has(unitId)) return tidakBerhak();
	const alasan = typeof isi.alasan === 'string' ? isi.alasan.trim() : '';
	return { unitId, tahun: tahun!, semester: semester!, alasan };
}

function simpanPeriode(periode: Periode) {
	const lama = periodeUnit(periode.unitId, periode.tahun, periode.semester);
	if (lama) Object.assign(lama, periode);
	else db.data.periode.push(periode);
}

export const periode = [
	http.get('*/api/periode', ({ request }) => {
		const akun = periksaHak('periode:kelola', 'opname:baca');
		if (akun instanceof Response) return akun;
		const cakupan = unitDiizinkan(akun, 'periode:kelola').union(
			unitDiizinkan(akun, 'opname:baca')
		);

		const semua = new Map<string, Periode>(db.data.periode.map((p) => [kunci(p), p]));
		for (const { unitId, tahun, semester, status } of db.data.opname) {
			const calon = { unitId, tahun, semester, status: 'TERBUKA' as const, ditutupPada: null };
			if (status === 'SAH' && !semua.has(kunci(calon))) semua.set(kunci(calon), calon);
		}

		const nama = (id: string) => db.data.unit.find((u) => u.id === id)?.nama ?? id;
		const baris = [...semua.values()]
			.filter((p) => cakupan.has(p.unitId))
			.sort(
				(a, b) =>
					b.tahun - a.tahun ||
					b.semester - a.semester ||
					nama(a.unitId).localeCompare(nama(b.unitId), 'id')
			);
		return halamanDari(request, baris, (p) => [
			nama(p.unitId),
			`${NAMA_SEMESTER[p.semester]} ${p.tahun}`
		]);
	}),

	http.post('*/api/periode/tutup', async ({ request }) => {
		const akun = periksaHak('periode:kelola');
		if (akun instanceof Response) return akun;
		const isi = await isianPeriode(request, akun);
		if (isi instanceof Response) return isi;
		const { unitId, tahun, semester } = isi;

		const lama = periodeUnit(unitId, tahun, semester);
		if (lama?.status === 'TERTUTUP') {
			return galat(409, 'STATUS_TIDAK_SESUAI', 'Semester ini sudah ditutup');
		}
		if (hariIni() <= rentangSemester(tahun, semester).sampai) {
			return galat(
				422,
				'SEMESTER_BELUM_BERAKHIR',
				`${NAMA_SEMESTER[semester]} ${tahun} baru bisa ditutup sesudah hari terakhirnya`
			);
		}
		// Yang terbaru menggantikan opname sah sebelumnya.
		const sah = db.data.opname.findLast(
			(o) =>
				o.unitId === unitId && o.tahun === tahun && o.semester === semester && o.status === 'SAH'
		);
		if (!sah) {
			return galat(
				422,
				'OPNAME_BELUM_SAH',
				`Stock opname ${NAMA_SEMESTER[semester]} ${tahun} unit ini belum disahkan`
			);
		}

		const usang = opnameUsang(sah);
		if (usang.length) {
			return galat(
				422,
				'OPNAME_USANG',
				`Opname ${sah.nomorBa} tanggal ${sah.tanggal} tidak lagi sesuai: ${usang.join('; ')}. ` +
					'Buat dan sahkan opname baru untuk semester ini.'
			);
		}

		const sebelum = lama ? { ...lama } : null;
		const baru: Periode = {
			unitId,
			tahun,
			semester,
			status: 'TERTUTUP',
			ditutupPada: new Date().toISOString()
		};
		simpanPeriode(baru);
		catat('PERIODE_DITUTUP', 'periode', kunci(baru), sebelum, { ...baru });
		db.simpan();
		return HttpResponse.json(baru);
	}),

	http.post('*/api/periode/buka', async ({ request }) => {
		const akun = periksaHak('periode:kelola');
		if (akun instanceof Response) return akun;
		const isi = await isianPeriode(request, akun);
		if (isi instanceof Response) return isi;
		const { unitId, tahun, semester, alasan } = isi;
		const salah = tidakSah({ alasan: cekWajib(alasan) });
		if (salah) return salah;

		const lama = periodeUnit(unitId, tahun, semester);
		if (lama?.status !== 'TERTUTUP') {
			return galat(409, 'STATUS_TIDAK_SESUAI', 'Semester ini tidak sedang ditutup');
		}
		if (bukuTerkunci(unitId, tahun)) {
			return galat(
				409,
				'STATUS_TIDAK_SESUAI',
				`Tutup buku ${tahun} sudah diajukan atau disahkan; semesternya tidak bisa dibuka`
			);
		}
		const sebelum = { ...lama };
		const baru: Periode = { unitId, tahun, semester, status: 'TERBUKA', ditutupPada: null };
		simpanPeriode(baru);
		catat('PERIODE_DIBUKA', 'periode', kunci(baru), sebelum, { ...baru, alasan });
		db.simpan();
		return HttpResponse.json(baru);
	})
];

import { http } from 'msw';
import { dariSen } from '#lib/angka.ts';
import type { components } from '#lib/api/schema.d.ts';
import { hariIni } from '#lib/transaksi.ts';
import { db } from '../db.ts';
import { idAsal, sisaLapisan } from '../stok.ts';
import { halamanDari, periksaHak, tidakBerhak, unitDiizinkan } from './akses.ts';

type Stok = components['schemas']['Stok'];

export const stok = [
	http.get('*/api/stok', ({ request }) => {
		const akun = periksaHak('transaksi:baca');
		if (akun instanceof Response) return akun;
		const query = new URL(request.url).searchParams;
		const unitId = query.get('unitId');
		const barangId = query.get('barangId');
		const tanggal = query.get('tanggal') || hariIni();
		const cakupan = unitDiizinkan(akun, 'transaksi:baca');
		if (unitId && !cakupan.has(unitId)) return tidakBerhak();

		// Satu daftar diminta per 100 baris; hitungannya cukup sekali.
		const kunci = `stok:${akun.id}:${unitId}:${barangId}:${tanggal}:${[...cakupan].join()}`;
		const hasil = db.ingat(kunci, () => {
			const hasil: Stok[] = [];
			for (const barang of db.data.barang) {
				if (barangId && barang.id !== barangId) continue;
				const { kejadian, sumber } = db.stok(barang.id);
				const sisa = sisaLapisan(kejadian, (t) => t <= tanggal);
				for (const unit of unitId ? [unitId] : cakupan) {
					const lapisan = sisa.filter((s) => s.unitId === unit);
					if (!lapisan.length) continue;
					hasil.push({
						unitId: unit,
						barangId: barang.id,
						barangNama: barang.nama,
						satuanDasar: barang.satuanDasar,
						qty: dariSen(lapisan.reduce((a, s) => a + s.qty, 0)),
						nilai: dariSen(lapisan.reduce((a, s) => a + s.nilai, 0)),
						lapisan: lapisan.map((s) => {
							const { transaksi } = sumber.get(idAsal(s.lapisanId))!;
							return {
								lapisanDokumen: transaksi.nomorDokumen,
								tanggalBeli: transaksi.tanggal,
								qtyDasar: dariSen(s.qty),
								nilai: dariSen(s.nilai)
							};
						})
					});
				}
			}
			return hasil;
		});
		return halamanDari(request, hasil, (s) => [s.barangNama]);
	})
];

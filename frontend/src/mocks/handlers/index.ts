import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { db } from '../db.ts';
import { galat } from './galat.ts';

export const handlers = [
	http.get('*/api/auth/saya', () => {
		const akun = db.data.pengguna.find(
			(p) => p.id === db.data.sesiPenggunaId && p.status === 'AKTIF'
		);
		if (!akun) return galat(401, 'BELUM_MASUK', 'Silakan masuk');

		const hak = db.data.peran
			.filter((p) => akun.peran.some((r) => r.kode === p.kode))
			.flatMap((p) => p.hak);
		const saya: components['schemas']['Saya'] = {
			id: akun.id,
			nama: akun.nama,
			email: akun.email,
			peran: akun.peran,
			hak: [...new Set(hak)],
			wajibGantiPassword: akun.wajibGantiPassword
		};
		return HttpResponse.json(saya);
	})
];

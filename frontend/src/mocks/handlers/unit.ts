import { http, HttpResponse } from 'msw';
import { db } from '../db.ts';
import { periksaHak, unitDiizinkan } from './akses.ts';

export const unit = [
	http.get('*/api/unit', () => {
		const akun = periksaHak('unit:baca');
		if (akun instanceof Response) return akun;
		const cakupan = unitDiizinkan(akun, 'unit:baca');
		return HttpResponse.json(db.data.unit.filter((u) => cakupan.has(u.id)));
	})
];

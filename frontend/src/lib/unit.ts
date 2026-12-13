import { ambil, api } from './api/client.ts';

/**
 * Pencari nama unit. Daftar publik memuat semua unit aktif beserta semua induknya (tujuan transfer
 * boleh di luar cakupan); `denganCakupan` menambah unit nonaktif dalam cakupan sendiri, dan butuh
 * `unit:baca`.
 */
export async function namaUnit(denganCakupan: boolean): Promise<(id: string) => string> {
	const [publik, cakupan] = await Promise.all([
		ambil(api.GET('/api/publik/unit')),
		denganCakupan ? ambil(api.GET('/api/unit')) : []
	]);
	const nama = new Map([...publik, ...cakupan].map((u) => [u.id, u.nama]));
	return (id) => nama.get(id) ?? id;
}

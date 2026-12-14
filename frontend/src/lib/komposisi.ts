import { keSen } from './angka.ts';

export type Irisan = { nama: string; sen: number; persen: number };

/** Nilai persediaan per barang (semua unit digabung): `n` terbesar, sisanya "Lainnya". */
export function komposisi(
	stok: { barangId: string; barangNama: string; nilai: string }[],
	n: number
): Irisan[] {
	const perBarang = new Map<string, { nama: string; sen: number }>();
	for (const s of stok) {
		const lama = perBarang.get(s.barangId)?.sen ?? 0;
		perBarang.set(s.barangId, { nama: s.barangNama, sen: lama + keSen(s.nilai) });
	}
	const urut = [...perBarang.values()].filter((b) => b.sen > 0).sort((a, b) => b.sen - a.sen);
	const total = urut.reduce((a, b) => a + b.sen, 0);
	const sisa = urut.slice(n).reduce((a, b) => a + b.sen, 0);
	const irisan = sisa ? [...urut.slice(0, n), { nama: 'Lainnya', sen: sisa }] : urut.slice(0, n);
	return irisan.map((b) => ({ ...b, persen: Math.round((b.sen / total) * 100) }));
}

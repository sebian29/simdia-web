import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { dariSen, keSen } from '../lib/angka.ts';
import {
	bagiBiaya,
	GalatPenilaian,
	nilaiBarang,
	StokKurang,
	type HasilNilai,
	type Kejadian
} from './penilaian.ts';

type KejadianJson = Omit<Kejadian, 'qty' | 'nilai'> & { qty: string; nilai?: string };
type Baris = { qty: string; nilai: string };

interface Kasus {
	nama: string;
	kejadian: KejadianJson[];
	harapan?: { alokasi: Baris[]; sisa: Baris[] };
	galat?: { kode: string; tersedia?: string; diminta?: string };
}

const fixture = <T>(nama: string): T =>
	JSON.parse(readFileSync(new URL(`../../../api/fixtures/${nama}`, import.meta.url), 'utf8'));

const kasus = fixture<Kasus[]>('penilaian.json');

const kejadian = (daftar: KejadianJson[]): Kejadian[] =>
	daftar.map(({ qty, nilai, ...sisa }) => ({
		...sisa,
		qty: keSen(qty),
		...(nilai === undefined ? {} : { nilai: keSen(nilai) })
	}));

const teks = <T extends { qty: number; nilai: number }>(baris: T[]) =>
	baris.map((b) => ({ ...b, qty: dariSen(b.qty), nilai: dariSen(b.nilai) }));

const tulis = ({ alokasi, sisa }: HasilNilai) => ({ alokasi: teks(alokasi), sisa: teks(sisa) });

/** Hasil, atau galat beserta isiannya dalam bentuk fixture. */
function jalankan(daftar: Kejadian[]) {
	try {
		return { harapan: tulis(nilaiBarang(daftar)) };
	} catch (galat) {
		if (!(galat instanceof GalatPenilaian)) throw galat;
		const isi = { kode: galat.kode, kejadianId: galat.kejadianId };
		return {
			galat:
				galat instanceof StokKurang
					? {
							...isi,
							unitId: galat.unitId,
							tersedia: dariSen(galat.tersedia),
							diminta: dariSen(galat.diminta)
						}
					: isi
		};
	}
}

/** Pembangkit acak berbenih, supaya kegagalan bisa diulang. */
function acak(benih: number) {
	return (batas: number) => {
		benih = (benih * 48271) % 2147483647;
		return benih % batas;
	};
}

function diacak<T>(daftar: T[], r: (batas: number) => number): T[] {
	const hasil = [...daftar];
	for (let i = hasil.length - 1; i > 0; i--) {
		const j = r(i + 1);
		[hasil[i], hasil[j]] = [hasil[j], hasil[i]];
	}
	return hasil;
}

describe('fixture penilaian', () => {
	test.each(kasus)('$nama', ({ kejadian: daftar, harapan, galat }) => {
		expect(jalankan(kejadian(daftar))).toEqual(galat ? { galat } : { harapan });
	});

	test.each(kasus)('$nama: urutan masukan tidak mengubah hasil', ({ kejadian: daftar }) => {
		const asli = jalankan(kejadian(daftar));
		const r = acak(7);
		expect(jalankan(kejadian(daftar).reverse())).toEqual(asli);
		for (let i = 0; i < 20; i++) expect(jalankan(diacak(kejadian(daftar), r))).toEqual(asli);
	});
});

describe('sifat mesin', () => {
	test('masukan tidak diubah', () => {
		const daftar = kejadian(kasus.find((k) => k.nama === 'koreksi-dari-penyaluran')!.kejadian);
		const salinan = structuredClone(daftar);

		nilaiBarang(daftar);
		nilaiBarang(daftar);

		expect(daftar).toEqual(salinan);
	});

	test('koreksi dari penyaluran memakai harga asal walau nilai diisi', () => {
		const daftar = kejadian(kasus.find((k) => k.nama === 'koreksi-dari-penyaluran')!.kejadian);
		daftar[2].nilai = 1;

		expect(nilaiBarang(daftar).sisa.at(-1)).toMatchObject({ lapisanId: 'm2', nilai: 10400000 });
	});

	test('nilai nol adalah harga, bukan harga yang tidak ada', () => {
		const hasil = nilaiBarang(
			kejadian([
				{ id: 'h', urutan: 1, tanggal: '2026-01-01', unitId: 'A', jenis: 'MASUK', qty: '1', nilai: '0' },
				{ id: 'k', urutan: 2, tanggal: '2026-01-02', unitId: 'A', jenis: 'MASUK', qty: '2', koreksi: true }
			])
		);

		expect(hasil.sisa.map((s) => s.nilai)).toEqual([0, 0]);
	});

	test('1000 rangkaian acak: stok tidak minus dan nilai seimbang', () => {
		for (let benih = 1; benih <= 1000; benih++) {
			const r = acak(benih);
			const stok = { A: 0, B: 0 };
			const daftar: Kejadian[] = [];
			let masuk = 0;
			for (let i = 0; i < 30; i++) {
				const unitId = r(2) ? 'A' : 'B';
				const tujuan = unitId === 'A' ? 'B' : 'A';
				const dasar = { id: `e${i}`, urutan: i, tanggal: '2026-01-01', unitId };
				if (!stok[unitId] || r(3) === 0) {
					const qty = 1 + r(2000);
					const nilai = r(1_000_000);
					daftar.push({ ...dasar, jenis: 'MASUK', qty, nilai });
					stok[unitId] += qty;
					masuk += nilai;
				} else {
					const qty = 1 + r(stok[unitId]);
					stok[unitId] -= qty;
					if (r(2)) {
						daftar.push({ ...dasar, jenis: 'TRANSFER', qty, unitTujuanId: tujuan });
						stok[tujuan] += qty;
					} else daftar.push({ ...dasar, jenis: 'KELUAR', qty });
				}
			}

			const { alokasi, sisa } = nilaiBarang(daftar);

			const transfer = new Set(daftar.filter((k) => k.jenis === 'TRANSFER').map((k) => k.id));
			const jumlah = (baris: { nilai: number }[]) => baris.reduce((a, b) => a + b.nilai, 0);
			expect(jumlah(alokasi.filter((a) => !transfer.has(a.kejadianId))) + jumlah(sisa)).toBe(masuk);
			for (const u of ['A', 'B'] as const) {
				const tinggal = sisa.filter((s) => s.unitId === u).reduce((a, s) => a + s.qty, 0);
				expect(tinggal).toBe(stok[u]);
			}
			expect([...alokasi, ...sisa].every((b) => b.nilai >= 0 && b.qty > 0)).toBe(true);
		}
	});
});

describe('fixture biaya', () => {
	test.each(
		fixture<{ nama: string; nilaiBaris: string[]; biaya: string; harapan: string[] }[]>('biaya.json')
	)('$nama', ({ nilaiBaris, biaya, harapan }) => {
		const hasil = bagiBiaya(nilaiBaris.map(keSen), keSen(biaya));

		expect(hasil).toEqual(harapan.map(keSen));
		expect(hasil.map(dariSen)).toEqual(harapan);
	});
});

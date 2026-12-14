import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import { cekFaktor, cekWajib } from '#lib/validasi.ts';
import { db, type AkunMock, type DataMock } from '../db.ts';
import {
	halamanDari,
	periksaHak,
	punyaDiPuncak,
	tidakDitemukan,
	unitDiizinkan
} from './akses.ts';
import { catat } from './audit.ts';
import { badan, galat, tidakSah } from './galat.ts';

type Skema = components['schemas'];
type Simpul = DataMock['kodeBarang'][number];
type Barang = DataMock['barang'][number];

const LEVEL_BARANG = 7;

const teks = (nilai: unknown) => (typeof nilai === 'string' ? nilai.trim() : '');

const cariSimpul = (id: unknown) => db.data.kodeBarang.find((k) => k.id === id);

const punyaAnak = (id: string) => db.data.kodeBarang.some((k) => k.parentId === id);

const simpulPublik = (s: Simpul): Skema['KodeBarang'] => ({ ...s, punyaAnak: punyaAnak(s.id) });

/** Simpul beserta semua induknya aktif. */
function cabangAktif(s: Simpul | undefined): boolean {
	return !!s?.aktif && (s.parentId === null || cabangAktif(cariSimpul(s.parentId)));
}

export const bolehDipakaiBarang = (s: Simpul) =>
	s.level === LEVEL_BARANG && s.kode.startsWith('1.1.7.') && cabangAktif(s);

/** Pesan galat bila `kode` bukan kode induk ditambah satu segmen angka. */
function cekKode(kode: string, induk: Simpul | undefined) {
	const awalan = induk ? `${induk.kode}.` : '';
	return kode.startsWith(awalan) && /^\d+$/.test(kode.slice(awalan.length))
		? null
		: induk
			? `Kode harus ${awalan} diikuti satu segmen angka`
			: 'Kode akar berupa satu segmen angka';
}

function kodeGanda(kode: string, kecuali?: string) {
	if (!db.data.kodeBarang.some((k) => k.id !== kecuali && k.kode === kode)) return;
	return galat(409, 'KODE_GANDA', 'Kode barang sudah dipakai', {
		kode: 'Kode barang sudah dipakai'
	});
}

export const bertransaksi = (barangId: string) =>
	db
		.ingat('bertransaksi', () => new Set(db.data.transaksi.flatMap((t) => t.item.map((i) => i.barangId))))
		.has(barangId);

/** Barang dipakai semua SKPD, jadi sesudah bertransaksi hanya unit puncak yang boleh mengubahnya. */
export const bolehUbah = (akun: AkunMock, barangId: string) =>
	unitDiizinkan(akun, 'barang:kelola').size > 0 &&
	(!bertransaksi(barangId) || punyaDiPuncak(akun, 'barang:kelola'));

const barangUntuk = (akun: AkunMock) => (b: Barang): Skema['Barang'] => ({
	...b,
	bolehUbah: bolehUbah(akun, b.id)
});

/**
 * Nama baku dari master satuan; undefined bila tidak terdaftar atau nonaktif. Yang sudah melekat
 * pada barang itu tetap diterima.
 */
function satuanMaster(nama: string, lama?: Barang) {
	if (lama && [lama.satuanDasar, ...lama.satuan.map((s) => s.satuan)].includes(nama)) return nama;
	return db.data.satuan.find((s) => s.aktif && s.nama.toLowerCase() === nama.toLowerCase())?.nama;
}

const BUKAN_MASTER = 'Pilih satuan dari daftar master';

/** Pemeriksaan nama, satuan dasar, dan konversi; `rapi` memuat faktor dua desimal. */
export function salahBarang(
	{ nama, satuanDasar, satuan }: Omit<Barang, 'id' | 'kodeBarangId' | 'kode' | 'nusp'>,
	lama?: Barang
) {
	const salah: Record<string, string | null> = {
		nama: cekWajib(nama),
		satuanDasar:
			cekWajib(satuanDasar) ?? (satuanMaster(satuanDasar, lama) ? null : BUKAN_MASTER),
		satuan: Array.isArray(satuan) ? null : 'Daftar satuan tidak sah'
	};
	const dipakai = new Set([satuanDasar.toLowerCase()]);
	const rapi = (Array.isArray(satuan) ? satuan : []).map((s, i) => {
		const nama = teks(s?.satuan);
		const faktor = teks(s?.faktor);
		salah[`satuan[${i}].satuan`] =
			cekWajib(nama) ??
			(dipakai.has(nama.toLowerCase())
				? 'Satuan sudah terdaftar'
				: satuanMaster(nama, lama)
					? null
					: BUKAN_MASTER);
		salah[`satuan[${i}].faktor`] = cekFaktor(faktor);
		dipakai.add(nama.toLowerCase());
		const [bulat, pecahan = ''] = faktor.split('.');
		return { satuan: satuanMaster(nama, lama) ?? nama, faktor: `${Number(bulat)}.${pecahan.padEnd(2, '0')}` };
	});
	return { salah, rapi, dasar: satuanMaster(satuanDasar, lama) ?? satuanDasar };
}

function periksaBarang(...isi: Parameters<typeof salahBarang>) {
	const { salah, ...lain } = salahBarang(...isi);
	return { balasan: tidakSah(salah), ...lain };
}

export const barang = [
	http.get('*/api/kode-barang', ({ request }) => {
		const akun = periksaHak('kodefikasi:baca');
		if (akun instanceof Response) return akun;
		const query = new URL(request.url).searchParams;
		const parentId = query.get('parentId');
		const cari = teks(query.get('cari')).toLowerCase();
		const untukBarang = query.get('untukBarang') === 'true';
		const memuat = (k: Simpul) => `${k.kode} ${k.nama}`.toLowerCase().includes(cari);
		const cocok = db.data.kodeBarang
			.filter((k) => {
				if (untukBarang) return bolehDipakaiBarang(k) && memuat(k);
				return cari ? memuat(k) : k.parentId === parentId;
			})
			.sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
		const dibatasi = untukBarang || cari ? cocok.slice(0, 100) : cocok;
		return HttpResponse.json(dibatasi.map(simpulPublik));
	}),

	http.post('*/api/kode-barang', async ({ request }) => {
		const akun = periksaHak('kodefikasi:kelola');
		if (akun instanceof Response) return akun;

		const isi = (await badan<Skema['KodeBarangInput'] | null>(request)) ?? {
			parentId: null,
			kode: '',
			nama: ''
		};
		const kode = teks(isi.kode);
		const nama = teks(isi.nama);
		const induk = cariSimpul(isi.parentId);
		const salahInduk =
			isi.parentId !== null && !induk
				? 'Simpul induk tidak ditemukan'
				: induk && induk.level >= LEVEL_BARANG
					? 'Tingkat 7 tidak bisa punya turunan'
					: induk && !cabangAktif(induk)
						? 'Simpul induk tidak aktif'
						: null;
		const salah = tidakSah({
			parentId: salahInduk,
			kode: salahInduk ? cekWajib(kode) : cekKode(kode, induk),
			nama: cekWajib(nama)
		});
		if (salah) return salah;
		const ganda = kodeGanda(kode);
		if (ganda) return ganda;

		const baru: Simpul = {
			id: crypto.randomUUID(),
			parentId: induk?.id ?? null,
			level: (induk?.level ?? 0) + 1,
			kode,
			nama,
			aktif: true
		};
		db.data.kodeBarang.push(baru);
		catat('KODE_BARANG_DIBUAT', 'kode_barang', baru.id, null, { ...baru });
		db.simpan();
		return HttpResponse.json(simpulPublik(baru), { status: 201 });
	}),

	http.patch('*/api/kode-barang/:id', async ({ params, request }) => {
		const akun = periksaHak('kodefikasi:kelola');
		if (akun instanceof Response) return akun;
		const isi = (await badan<Skema['KodeBarangUbah'] | null>(request)) ?? {};

		const lama = cariSimpul(params.id);
		if (!lama) return tidakDitemukan();
		const kode = isi.kode === undefined ? lama.kode : teks(isi.kode);
		const nama = isi.nama === undefined ? lama.nama : teks(isi.nama);
		const aktif = isi.aktif ?? lama.aktif;
		const salah = tidakSah({
			kode: kode === lama.kode ? null : cekKode(kode, cariSimpul(lama.parentId)),
			nama: cekWajib(nama),
			aktif: typeof aktif === 'boolean' ? null : 'Harus ya atau tidak'
		});
		if (salah) return salah;
		if (kode !== lama.kode) {
			// Kode dipakai sebagai awalan turunan dan disalin ke barang.
			if (punyaAnak(lama.id) || db.data.barang.some((b) => b.kodeBarangId === lama.id)) {
				const pesan = 'Kode yang sudah punya turunan atau barang tidak bisa diganti';
				return galat(409, 'STATUS_TIDAK_SESUAI', pesan, { kode: pesan });
			}
			const ganda = kodeGanda(kode, lama.id);
			if (ganda) return ganda;
		}

		const sebelum = { ...lama };
		Object.assign(lama, { kode, nama, aktif });
		catat('KODE_BARANG_DIUBAH', 'kode_barang', lama.id, sebelum, { ...lama });
		db.simpan();
		return HttpResponse.json(simpulPublik(lama));
	}),

	http.get('*/api/barang', ({ request }) => {
		const akun = periksaHak('barang:baca');
		if (akun instanceof Response) return akun;
		const baris = [...db.data.barang].sort(
			(a, b) =>
				a.kode.localeCompare(b.kode, 'id', { numeric: true }) || a.nusp.localeCompare(b.nusp)
		);
		return halamanDari(request, baris.map(barangUntuk(akun)), (b) => [b.kode, b.nusp, b.nama]);
	}),

	http.get('*/api/barang/:id', ({ params }) => {
		const akun = periksaHak('barang:baca');
		if (akun instanceof Response) return akun;
		const barang = db.data.barang.find((b) => b.id === params.id);
		return barang ? HttpResponse.json(barangUntuk(akun)(barang)) : tidakDitemukan();
	}),

	http.post('*/api/barang', async ({ request }) => {
		const akun = periksaHak('barang:kelola');
		if (akun instanceof Response) return akun;

		const isi = (await badan<Skema['BarangInput'] | null>(request)) ?? ({} as Skema['BarangInput']);
		const nama = teks(isi.nama);
		const satuanDasar = teks(isi.satuanDasar);
		const { balasan, rapi, dasar } = periksaBarang({ nama, satuanDasar, satuan: isi.satuan });
		if (balasan) return balasan;
		const simpul = cariSimpul(isi.kodeBarangId);
		if (
			!simpul || !bolehDipakaiBarang(simpul)
		) {
			return tidakSah({
				kodeBarangId: 'Pilih kode barang aktif tingkat 7 di bawah 1.1.7'
			})!;
		}

		const nomor = db.data.barang
			.filter((b) => b.kodeBarangId === simpul.id)
			.reduce((maks, b) => Math.max(maks, Number(b.nusp)), 0);
		const baru: Barang = {
			id: crypto.randomUUID(),
			kodeBarangId: simpul.id,
			kode: simpul.kode,
			nusp: String(nomor + 1).padStart(4, '0'),
			nama,
			satuanDasar: dasar,
			satuan: rapi
		};
		db.data.barang.push(baru);
		catat('BARANG_DIBUAT', 'barang', baru.id, null, { ...baru });
		db.simpan();
		return HttpResponse.json(barangUntuk(akun)(baru), { status: 201 });
	}),

	http.patch('*/api/barang/:id', async ({ params, request }) => {
		const akun = periksaHak('barang:kelola');
		if (akun instanceof Response) return akun;
		const isi = (await badan<Skema['BarangUbah'] | null>(request)) ?? {};

		const lama = db.data.barang.find((b) => b.id === params.id);
		if (!lama) return tidakDitemukan();
		if (!bolehUbah(akun, lama.id)) {
			const pesan = 'Barang yang sudah bertransaksi hanya bisa diubah pengelola barang di unit puncak';
			return galat(403, 'TIDAK_BERHAK', pesan);
		}
		const nama = isi.nama === undefined ? lama.nama : teks(isi.nama);
		const satuanDasar =
			isi.satuanDasar === undefined ? lama.satuanDasar : teks(isi.satuanDasar);
		const { balasan, rapi, dasar } = periksaBarang(
			{ nama, satuanDasar, satuan: isi.satuan ?? lama.satuan },
			lama
		);
		if (balasan) return balasan;
		if (dasar !== lama.satuanDasar && bertransaksi(lama.id)) {
			const pesan = 'Satuan dasar barang yang sudah bertransaksi tidak bisa diubah';
			return galat(422, 'SATUAN_DASAR_TERPAKAI', pesan, { satuanDasar: pesan });
		}

		const sebelum = { ...lama };
		Object.assign(lama, { nama, satuanDasar: dasar, satuan: rapi });
		catat('BARANG_DIUBAH', 'barang', lama.id, sebelum, { ...lama });
		db.simpan();
		return HttpResponse.json(barangUntuk(akun)(lama));
	})
];

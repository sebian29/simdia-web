/**
 * Ekspor dan impor di latar belakang. Di data tiruan prosesnya berjalan di tab peramban sedikit demi
 * sedikit; backend nanti menjalankannya di server dengan kontrak yang sama.
 */
import { http, HttpResponse } from 'msw';
import type { components } from '#lib/api/schema.d.ts';
import {
	ANGKA_TERPOTONG,
	BATAS_BARIS,
	KOLOM_BARANG,
	KOLOM_UNIT,
	type JenisPekerjaan
} from '#lib/lembarData.ts';
import { urutPohon } from '#lib/pohon.ts';
import { db, type AkunMock, type DataMock } from '../db.ts';
import { periksaHak, punyaDiPuncak, tidakBerhak, tidakDitemukan, unitDiizinkan } from './akses.ts';
import { catat } from './audit.ts';
import { bolehDipakaiBarang, bolehUbah, bertransaksi, salahBarang } from './barang.ts';
import { badan, galat, tidakSah } from './galat.ts';
import { BIDANG, salinNama } from './unit.ts';

type Skema = components['schemas'];
type Pekerjaan = DataMock['pekerjaan'][number];
type Barang = DataMock['barang'][number];
type Unit = Skema['Unit'];
type Hasil = 'baru' | 'diubah' | 'tetap';

const PER_PUTARAN = 100;
const JEDA = 30;
const GALAT_DISIMPAN = 100;

const HAK: Record<JenisPekerjaan, Skema['Hak']> = {
	EKSPOR_BARANG: 'barang:baca',
	IMPOR_BARANG: 'barang:kelola',
	EKSPOR_UNIT: 'unit:baca',
	IMPOR_UNIT: 'unit:kelola'
};

/** Pekerjaan yang pelaksananya masih hidup di halaman ini. */
const berjalan = new Set<string>();
/** Isi hasil ekspor; hanya di memori supaya penyimpanan peramban tidak penuh. */
const hasilEkspor = new Map<string, Skema['HasilEkspor']>();

const tahanTutup = (e: BeforeUnloadEvent) => e.preventDefault();

function tandai(id: string, hidup: boolean) {
	if (hidup) berjalan.add(id);
	else berjalan.delete(id);
	if (typeof window === 'undefined') return;
	if (berjalan.size) window.addEventListener('beforeunload', tahanTutup);
	else window.removeEventListener('beforeunload', tahanTutup);
}

/** Pekerjaan "berjalan" tanpa pelaksana berarti halamannya sempat dimuat ulang. */
function rapikan() {
	for (const p of db.data.pekerjaan) {
		if (p.status !== 'BERJALAN' || berjalan.has(p.id)) continue;
		p.status = 'GAGAL';
		p.selesai = new Date().toISOString();
		p.pesan =
			'Terhenti karena halaman dimuat ulang. Jalankan lagi; baris yang sudah masuk hanya diperbarui.';
	}
}

const publik = ({ pemilik: _, ...p }: Pekerjaan): Skema['Pekerjaan'] => p;

// ---------------------------------------------------------------------------
// Barang

const tulisKonversi = (b: Barang) => b.satuan.map((s) => `${s.satuan}=${s.faktor}`).join('; ');

/** "box=12; dus=144" menjadi daftar satuan; null bila bentuknya salah. */
function uraiKonversi(teks: string): Skema['Satuan'][] | null {
	const bagian = teks
		.split(';')
		.map((s) => s.trim())
		.filter(Boolean);
	const hasil = bagian.map((s) => /^(.+?)\s*[=:]\s*([\d.,]+)$/.exec(s));
	if (hasil.some((h) => !h)) return null;
	return hasil.map((h) => ({ satuan: h![1].trim(), faktor: h![2].replace(',', '.') }));
}

function imporBarang(sel: string[], akun: AkunMock): Hasil {
	const [kode = '', nuspMentah = '', nama = '', satuanDasar = '', konversi = ''] = sel;
	const simpul = db.data.kodeBarang.find((k) => k.kode === kode);
	if (!simpul) throw `Kode barang ${kode || '(kosong)'} tidak ada di kodefikasi`;
	if (!bolehDipakaiBarang(simpul)) {
		throw `Kode ${kode} harus kode aktif tingkat 7 di bawah 1.1.7`;
	}
	const nusp = nuspMentah ? nuspMentah.padStart(4, '0') : '';
	const sekode = db.data.barang.filter((b) => b.kodeBarangId === simpul.id);
	const lama = nusp
		? sekode.find((b) => b.nusp === nusp)
		: sekode.find((b) => b.nama.toLowerCase() === nama.toLowerCase());

	const satuan = uraiKonversi(konversi);
	if (!satuan) throw 'Konversi ditulis seperti box=12; dus=144';
	const { salah, rapi, dasar } = salahBarang({ nama, satuanDasar, satuan }, lama);
	const pesan = Object.values(salah).filter(Boolean);
	if (pesan.length) throw pesan.join('. ');

	if (!lama) {
		const urut = sekode.reduce((maks, b) => Math.max(maks, Number(b.nusp)), 0) + 1;
		db.data.barang.push({
			id: crypto.randomUUID(),
			kodeBarangId: simpul.id,
			kode: simpul.kode,
			nusp: nusp || String(urut).padStart(4, '0'),
			nama,
			satuanDasar: dasar,
			satuan: rapi
		});
		return 'baru';
	}
	const isi = { nama, satuanDasar: dasar, satuan: rapi };
	const sama =
		lama.nama === isi.nama &&
		lama.satuanDasar === isi.satuanDasar &&
		JSON.stringify(lama.satuan) === JSON.stringify(isi.satuan);
	if (sama) return 'tetap';
	if (!bolehUbah(akun, lama.id)) {
		throw 'Barang yang sudah bertransaksi hanya bisa diubah pengelola barang di unit puncak';
	}
	if (isi.satuanDasar !== lama.satuanDasar && bertransaksi(lama.id)) {
		throw 'Satuan dasar barang yang sudah bertransaksi tidak bisa diubah';
	}
	Object.assign(lama, isi);
	return 'diubah';
}

const barisBarang = (): string[][] =>
	[...db.data.barang]
		.sort(
			(a, b) =>
				a.kode.localeCompare(b.kode, 'id', { numeric: true }) || a.nusp.localeCompare(b.nusp)
		)
		.map((b) => [b.kode, b.nusp, b.nama, b.satuanDasar, tulisKonversi(b)]);

// ---------------------------------------------------------------------------
// Unit kerja

/** Kode `urusan.bidang.opd.sub`; format tanpa kolom sub dianggap OPD itu sendiri. */
function uraiUnit(sel: string[]) {
	const pakaiSub = /^\d{1,2}$/.test(sel[3] ?? '');
	const [urusan = '', bidang = '', opd = ''] = sel;
	if (![urusan, bidang, opd].every((s) => /^\d{1,2}$/.test(s))) {
		throw 'Kode urusan, bidang, dan OPD harus angka';
	}
	const dua = (s: string) => s.padStart(2, '0');
	const kode = [urusan, dua(bidang), dua(opd), dua(pakaiSub ? sel[3] : '0')].join('.');
	const [nama = '', ...orang] = sel.slice(pakaiSub ? 4 : 3);
	return { kode, nama, orang };
}

function pejabatDari(orang: string[], lama: Skema['Pejabat'][]) {
	const hasil: Skema['Pejabat'][] = [];
	for (const i of [0, 3]) {
		const [nama = '', jabatan = '', nip = ''] = orang.slice(i, i + 3);
		if (!nama && !jabatan && !nip) continue;
		if (nip === ANGKA_TERPOTONG) {
			throw 'NIP tersimpan sebagai angka di Excel sehingga digit akhirnya hilang; jadikan kolomnya teks';
		}
		if (!nama || !jabatan || !nip) throw 'Nama, jabatan, dan NIP pejabat harus diisi lengkap';
		const pangkat = lama.find((p) => p.nip === nip)?.pangkat;
		hasil.push({ jabatan, nama, nip, ...(pangkat && { pangkat }) });
	}
	return hasil;
}

function imporUnit(sel: string[]): Hasil {
	const { kode, nama, orang } = uraiUnit(sel);
	if (!nama) throw 'Nama unit kosong';
	const lama = db.data.unit.find((u) => u.kodeLokasi === kode);
	const pejabat = pejabatDari(orang, lama?.pejabat ?? []);
	if (lama) {
		const baru = { ...lama, nama, ...(pejabat.length && { pejabat }) };
		if (JSON.stringify(baru) === JSON.stringify(lama)) return 'tetap';
		Object.assign(lama, baru);
		salinNama(lama);
		return 'diubah';
	}

	const opd = kode.endsWith('.00');
	const bidang = kode.split('.').slice(0, 2).join('.');
	if (opd && !BIDANG.has(bidang)) throw `Bidang urusan ${bidang} tidak dikenal`;
	const induk = opd
		? db.data.unit.find((u) => u.parentId === null)
		: db.data.unit.find((u) => u.kodeLokasi === `${kode.slice(0, -2)}00`);
	if (!induk) throw 'OPD induknya belum ada; sertakan baris OPD dengan kode sub 00';
	db.data.unit.push({
		id: crypto.randomUUID(),
		parentId: induk.id,
		jenis: opd ? 'PENGGUNA' : 'KUASA_PENGGUNA',
		kodeLokasi: kode,
		nama,
		...(opd && { bidangKode: bidang }),
		punyaGudang: true,
		pejabat,
		aktif: true
	});
	return 'baru';
}

/** Hanya unit berkode empat bagian, supaya berkasnya bisa diimpor lagi. */
function barisUnit(akun: AkunMock): string[][] {
	const cakupan = unitDiizinkan(akun, 'unit:baca');
	const orang = (p?: Skema['Pejabat']) => [p?.nama ?? '', p?.jabatan ?? '', p?.nip ?? ''];
	return urutPohon(db.data.unit)
		.filter((u: Unit) => cakupan.has(u.id) && u.kodeLokasi.split('.').length === 4)
		.map((u) => {
			const pengurus = u.pejabat.find((p) => /pengurus/i.test(p.jabatan));
			const kepala = u.pejabat.find((p) => p !== pengurus);
			return [...u.kodeLokasi.split('.'), u.nama, ...orang(kepala), ...orang(pengurus)];
		});
}

// ---------------------------------------------------------------------------
// Pelaksana

function jalankan(p: Pekerjaan, kerja: (i: number) => void) {
	tandai(p.id, true);
	let i = 0;
	const selesaikan = (status: Pekerjaan['status'], pesan = '') => {
		p.status = status;
		p.pesan = pesan;
		p.selesai = new Date().toISOString();
		tandai(p.id, false);
		db.simpan();
	};
	const putaran = () => {
		// Data bisa di-reset atau pekerjaan dibatalkan di antara dua putaran.
		if (!db.data.pekerjaan.includes(p)) return tandai(p.id, false);
		if (p.status !== 'BERJALAN') return selesaikan(p.status, p.pesan);
		try {
			for (const akhir = Math.min(i + PER_PUTARAN, p.total); i < akhir; i++) kerja(i);
		} catch (sebab) {
			selesaikan('GAGAL', 'Proses berhenti karena kesalahan tak terduga');
			throw sebab;
		}
		p.diproses = i;
		if (i < p.total) setTimeout(putaran, JEDA);
		else selesaikan('SELESAI');
	};
	setTimeout(putaran, JEDA);
}

function mulaiEkspor(p: Pekerjaan, kolom: string[], baris: string[][]) {
	p.total = baris.length;
	const hasil: string[][] = [];
	jalankan(p, (i) => {
		hasil.push(baris[i]);
		if (i === baris.length - 1) hasilEkspor.set(p.id, { kolom, baris: hasil });
	});
	if (!baris.length) hasilEkspor.set(p.id, { kolom, baris: [] });
}

/** Judul kolom dan baris kosong dilewati; nomor baris galat mengikuti nomor baris pada lembar. */
function mulaiImpor(p: Pekerjaan, lembar: string[][], satu: (sel: string[]) => Hasil) {
	const isi = lembar
		.map((sel, i) => ({ sel: sel.map((s) => s.trim()), nomor: i + 1 }))
		.filter(({ sel, nomor }) => sel.some(Boolean) && !(nomor === 1 && !/^\d/.test(sel[0])));
	// Induk harus ada sebelum turunannya.
	if (p.jenis === 'IMPOR_UNIT') {
		isi.sort((a, b) => Number(!/^0*$/.test(a.sel[3])) - Number(!/^0*$/.test(b.sel[3])));
	}
	p.total = isi.length;
	jalankan(p, (i) => {
		try {
			const hasil = satu(isi[i].sel);
			if (hasil !== 'tetap') p[hasil]++;
		} catch (sebab) {
			if (typeof sebab !== 'string') throw sebab;
			p.gagal++;
			if (p.galat.length < GALAT_DISIMPAN) p.galat.push({ baris: isi[i].nomor, pesan: sebab });
		}
	});
}

const milik = (akun: AkunMock, id: unknown) =>
	db.data.pekerjaan.find((p) => p.id === id && p.pemilik === akun.id);

export const pekerjaan = [
	http.get('*/api/pekerjaan', () => {
		const akun = periksaHak('barang:baca', 'unit:baca');
		if (akun instanceof Response) return akun;
		rapikan();
		const milikSaya = db.data.pekerjaan.filter((p) => p.pemilik === akun.id);
		return HttpResponse.json(milikSaya.map(publik).reverse());
	}),

	http.post('*/api/pekerjaan', async ({ request }) => {
		const akun = periksaHak('barang:baca', 'unit:baca');
		if (akun instanceof Response) return akun;
		const isi = await badan<Skema['PekerjaanInput'] | null>(request);
		const jenis = isi?.jenis;
		if (!jenis || !Object.hasOwn(HAK, jenis)) return tidakSah({ jenis: 'Jenis tidak dikenal' })!;
		const boleh =
			jenis === 'IMPOR_UNIT'
				? punyaDiPuncak(akun, HAK[jenis])
				: unitDiizinkan(akun, HAK[jenis]).size > 0;
		if (!boleh) return tidakBerhak();

		const impor = jenis.startsWith('IMPOR');
		const lembar = isi.baris ?? [];
		if (impor) {
			const salah = tidakSah({
				baris: !lembar.length
					? 'Berkas tidak berisi baris'
					: lembar.length > BATAS_BARIS
						? `Paling banyak ${BATAS_BARIS} baris per berkas`
						: null
			});
			if (salah) return salah;
			rapikan();
			if (
				db.data.pekerjaan.some(
					(p) => p.pemilik === akun.id && p.status === 'BERJALAN' && p.jenis.startsWith('IMPOR')
				)
			) {
				return galat(409, 'STATUS_TIDAK_SESUAI', 'Tunggu impor yang sedang berjalan selesai');
			}
		}

		const baru: Pekerjaan = {
			id: crypto.randomUUID(),
			pemilik: akun.id,
			jenis,
			status: 'BERJALAN',
			namaBerkas: isi.namaBerkas ?? '',
			total: 0,
			diproses: 0,
			baru: 0,
			diubah: 0,
			gagal: 0,
			galat: [],
			pesan: '',
			dibuat: new Date().toISOString(),
			selesai: null
		};
		db.data.pekerjaan.push(baru);
		catat(jenis, 'pekerjaan', baru.id, null, {
			namaBerkas: baru.namaBerkas,
			...(impor && { baris: lembar.length })
		});

		if (jenis === 'IMPOR_BARANG') mulaiImpor(baru, lembar, (sel) => imporBarang(sel, akun));
		else if (jenis === 'IMPOR_UNIT') mulaiImpor(baru, lembar, imporUnit);
		else if (jenis === 'EKSPOR_BARANG') mulaiEkspor(baru, KOLOM_BARANG, barisBarang());
		else mulaiEkspor(baru, KOLOM_UNIT, barisUnit(akun));
		db.simpan();
		return HttpResponse.json(publik(baru), { status: 202 });
	}),

	http.get('*/api/pekerjaan/:id/hasil', ({ params }) => {
		const akun = periksaHak('barang:baca', 'unit:baca');
		if (akun instanceof Response) return akun;
		const p = milik(akun, params.id);
		const hasil = p?.status === 'SELESAI' ? hasilEkspor.get(p.id) : undefined;
		return hasil ? HttpResponse.json(hasil) : tidakDitemukan();
	}),

	http.post('*/api/pekerjaan/:id/batalkan', ({ params }) => {
		const akun = periksaHak('barang:baca', 'unit:baca');
		if (akun instanceof Response) return akun;
		const p = milik(akun, params.id);
		if (!p) return tidakDitemukan();
		if (p.status !== 'BERJALAN') {
			return galat(409, 'STATUS_TIDAK_SESUAI', 'Proses sudah selesai');
		}
		p.status = 'DIBATALKAN';
		p.pesan = 'Dibatalkan. Baris yang sudah diproses tetap tersimpan.';
		p.selesai = new Date().toISOString();
		db.simpan();
		return HttpResponse.json(publik(p));
	})
];

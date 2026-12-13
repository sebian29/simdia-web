/**
 * Uang dan jumlah dihitung sebagai bilangan bulat seperseratus (sen untuk uang).
 * Perkalian memakai BigInt; hasil di luar bilangan bulat aman ditolak, tidak dibulatkan diam-diam.
 */

function aman(nilai: number | bigint): number {
	const n = Number(nilai);
	if (!Number.isSafeInteger(n)) throw new RangeError(`Angka di luar jangkauan: ${nilai}`);
	// -0 + 0 = 0
	return n + 0;
}

/** "8333.33" menjadi 833333. */
export function keSen(s: string): number {
	const cocok = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(s);
	if (!cocok) throw new RangeError(`Angka tidak sah: ${s}`);
	const [, tanda, bulat, pecahan = ''] = cocok;
	return aman(Number(tanda + bulat + pecahan.padEnd(2, '0')));
}

/** 833333 menjadi "8333.33". */
export function dariSen(n: number): string {
	const angka = String(Math.abs(aman(n))).padStart(3, '0');
	return `${n < 0 ? '-' : ''}${angka.slice(0, -2)}.${angka.slice(-2)}`;
}

/** a x b / c, HALF_UP (menjauhi nol); c harus positif. */
export function kaliBagi(a: number, b: number, c: number): number {
	const hasil = BigInt(a) * BigInt(b);
	const pembagi = BigInt(c);
	const bulat = ((hasil < 0n ? -hasil : hasil) * 2n + pembagi) / (pembagi * 2n);
	return aman(hasil < 0n ? -bulat : bulat);
}

/**
 * Membagi biaya dokumen (sen) ke baris sebanding nilai harganya, atau rata bila semua 0.
 * Tiap bagian dipotong ke arah nol; sisanya ke baris terakhir yang nilainya bukan 0.
 */
export function bagiBiaya(nilaiBaris: number[], biaya: number): number[] {
	if (!nilaiBaris.length) return [];
	const jumlah = nilaiBaris.reduce((a, b) => a + BigInt(b), 0n);
	const bagian = nilaiBaris.map((nilai) =>
		aman(
			jumlah
				? (BigInt(biaya) * BigInt(nilai)) / jumlah
				: BigInt(biaya) / BigInt(nilaiBaris.length)
		)
	);
	const terakhir = nilaiBaris.findLastIndex((nilai) => nilai !== 0);
	const penerima = terakhir < 0 ? nilaiBaris.length - 1 : terakhir;
	bagian[penerima] = aman(bagian[penerima] + biaya - bagian.reduce((a, b) => a + b, 0));
	return bagian;
}

const ribuan = (bulat: string) => bulat.replace(/\B(?=(\d{3})+$)/g, '.');

/** "100000.00" menjadi "Rp100.000,00". */
export function rupiah(s: string): string {
	const [bulat, pecahan] = dariSen(Math.abs(keSen(s))).split('.');
	return `${keSen(s) < 0 ? '-' : ''}Rp${ribuan(bulat)},${pecahan}`;
}

/** "1000.50" menjadi "1.000,5". */
export function tulisJumlah(s: string): string {
	const [bulat, pecahan] = dariSen(keSen(s)).split('.');
	const sisa = pecahan.replace(/0+$/, '');
	return `${ribuan(bulat)}${sisa && `,${sisa}`}`;
}

/** Jumlah satuan dasar diurai ke satuan terbesar lebih dulu, misalnya "1 box 3 pcs". */
export function uraiSatuan(
	qtyDasar: string,
	satuan: { satuan: string; faktor: string }[],
	dasar: string
): string {
	let sisa = keSen(qtyDasar);
	const bagian: string[] = [];
	const besar = satuan
		.map((s) => ({ nama: s.satuan, faktor: keSen(s.faktor) }))
		.filter((s) => s.faktor > 100)
		.sort((a, b) => b.faktor - a.faktor);
	for (const { nama, faktor } of besar) {
		const utuh = Math.floor(sisa / faktor);
		if (utuh <= 0) continue;
		bagian.push(`${ribuan(String(utuh))} ${nama}`);
		sisa -= utuh * faktor;
	}
	if (sisa || !bagian.length) bagian.push(`${tulisJumlah(dariSen(sisa))} ${dasar}`);
	return bagian.join(' ');
}

/** Pesan bila titik diikuti tiga angka diawali 0 ("0.500": setengah atau lima ratus?), atau null. */
export function angkaAmbigu(isian: string): string | null {
	return /^-?0\d*\.\d{3}/.test(isian.trim())
		? 'Angka ambigu: untuk desimal pakai koma (0,5), untuk ribuan jangan diawali 0 (500)'
		: null;
}

/**
 * Isian pengguna menjadi desimal API, atau null bila bukan angka. Titik diikuti tiga angka adalah
 * pemisah ribuan ("1.500"); selain itu titik atau koma adalah desimal, paling banyak dua angka.
 */
export function keDesimal(isian: string): string | null {
	const teks = isian.trim();
	const cocok =
		/^(-?[1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(teks) ??
		/^(-?\d+)(?:[.,](\d{1,2}))?$/.exec(teks);
	if (!cocok) return null;
	const [, bulat, pecahan = ''] = cocok;
	const nilai = Number(bulat.replaceAll('.', '') + pecahan.padEnd(2, '0'));
	return Number.isSafeInteger(nilai) ? dariSen(nilai) : null;
}

/** Tiap pemeriksa membalas pesan galat, atau null bila isian sah. */

export function cekWajib(nilai: string): string | null {
	return nilai.trim() ? null : 'Wajib diisi';
}

export function cekEmail(email: string): string | null {
	return cekWajib(email) ?? (/^[^\s@]+@[^\s@]+$/.test(email) ? null : 'Format email tidak valid');
}

export function cekPassword(p: string): string | null {
	return p.length >= 12 ? null : 'Minimal 12 karakter';
}

export function cekNip(n: string): string | null {
	return /^\d{18}$/.test(n) ? null : 'NIP harus 18 digit';
}

/** Tujuan `?lanjut=`: hanya jalur di aplikasi ini, selain itu beranda. */
export function tujuanAman(lanjut: string | null): string {
	if (!lanjut?.startsWith('/')) return '/';

	// Diurai seperti peramban, yang menganggap `\` sebagai `/` dan membuang tab.
	const asal = 'http://app.invalid';
	// `//` dan `//[` tidak bisa diurai sama sekali.
	if (!URL.canParse(lanjut, asal)) return '/';
	const url = new URL(lanjut, asal);
	// `/.//host` terurai menjadi jalur `//host`, yang berarti situs lain bila dipakai lagi.
	if (url.origin !== asal || url.pathname.startsWith('//')) return '/';
	return url.pathname + url.search + url.hash;
}

/** Faktor konversi NUMERIC(14,2) bertitik desimal dan lebih dari nol. */
export function cekFaktor(faktor: string): string | null {
	return /^\d{1,12}(\.\d{1,2})?$/.test(faktor) && /[1-9]/.test(faktor)
		? null
		: 'Angka lebih dari nol, paling banyak dua angka di belakang koma';
}

/** Faktor dari API ("2.50") untuk ditampilkan dan diisikan ("2,5"). */
export function tulisFaktor(faktor: string): string {
	const [bulat, pecahan = ''] = faktor.split('.');
	const sisa = pecahan.replace(/0+$/, '');
	return `${bulat}${sisa && `,${sisa}`}`;
}

export const tulisKonversi = (
	{ satuan, faktor }: { satuan: string; faktor: string },
	satuanDasar: string
): string => `1 ${satuan} = ${tulisFaktor(faktor)} ${satuanDasar}`;

import { expect, test } from 'vitest';
import { cekEmail, cekNip, cekPassword, tujuanAman, cekFaktor, tulisKonversi } from './validasi.ts';

test('aturan password dan NIP', () => {
	expect(cekPassword('abc')).toBe('Minimal 12 karakter');
	expect(cekPassword('sandi-panjang-123')).toBeNull();
	expect(cekNip('123')).toBe('NIP harus 18 digit');
	expect(cekNip('199001012015011001')).toBeNull();
});

test('NIP hanya angka', () => {
	expect(cekNip('19900101201501100x')).toBe('NIP harus 18 digit');
	expect(cekNip('1990010120150110012')).toBe('NIP harus 18 digit');
});

test('format email', () => {
	expect(cekEmail('')).toBe('Wajib diisi');
	expect(cekEmail('bukan-email')).toBe('Format email tidak valid');
	expect(cekEmail('nama@contoh.test')).toBeNull();
});

test('lanjut menerima jalur di aplikasi ini beserta query dan hash', () => {
	expect(tujuanAman('/laporan')).toBe('/laporan');
	expect(tujuanAman('/transaksi?halaman=2#bawah')).toBe('/transaksi?halaman=2#bawah');
});

test.each([
	null,
	'',
	'laporan',
	'https://jahat.example/',
	'//jahat.example',
	'/\\jahat.example',
	'/\t/jahat.example',
	'/.//jahat.example',
	'javascript:alert(1)',
	// Tanpa host: tidak bisa diurai sebagai URL.
	'//',
	'/\\',
	'//['
])('lanjut %j dibuang', (lanjut) => {
	expect(tujuanAman(lanjut)).toBe('/');
});

test('faktor konversi harus angka lebih dari nol', () => {
	for (const sah of ['12', '12.00', '0.01', '999999999999.99']) {
		expect(cekFaktor(sah), sah).toBeNull();
	}
	for (const salah of ['', '0', '0.00', '-1', 'abc', '1.234', '1e3', '1000000000000']) {
		expect(cekFaktor(salah), salah).not.toBeNull();
	}
});

test('konversi ditulis dengan koma desimal tanpa nol sisa', () => {
	expect(tulisKonversi({ satuan: 'box', faktor: '12.00' }, 'pcs')).toBe('1 box = 12 pcs');
	expect(tulisKonversi({ satuan: 'lusin', faktor: '2.50' }, 'pak')).toBe('1 lusin = 2,5 pak');
	expect(tulisKonversi({ satuan: 'dus', faktor: '100.00' }, 'buah')).toBe('1 dus = 100 buah');
});

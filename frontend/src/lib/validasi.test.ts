import { expect, test } from 'vitest';
import { cekEmail, cekNip, cekPassword, tujuanAman } from './validasi.ts';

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

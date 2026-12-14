import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { db } from './db.ts';

beforeEach(() => db.reset());
afterEach(() => vi.unstubAllGlobals());

test('reset mengembalikan data contoh', () => {
	const jumlah = db.data.pengguna.length;
	db.data.pengguna.pop();
	db.data.sesiPenggunaId = 'p-admin';

	db.reset();

	expect(db.data.pengguna).toHaveLength(jumlah);
	expect(db.data.sesiPenggunaId).toBeNull();
});

test('satu akun aktif per peran dengan password contoh', () => {
	const peran = db.data.pengguna.flatMap((p) => p.peran.map((r) => r.kode));

	expect(peran.sort()).toEqual(db.data.peran.map((p) => p.kode).sort());
	expect(db.data.pengguna.every((p) => p.status === 'AKTIF')).toBe(true);
	expect(db.data.pengguna.every((p) => p.password === 'Contoh-sandi-123')).toBe(true);
});

test('hak tiap peran mengikuti matriks induk', () => {
	const baca = [
		'pengguna:baca',
		'unit:baca',
		'kodefikasi:baca',
		'barang:baca',
		'transaksi:baca',
		'opname:baca',
		'laporan:baca',
		'audit:baca',
		'tutupbuku:baca'
	];
	const pengurusUnit = [
		'unit:baca',
		'kodefikasi:baca',
		'barang:baca',
		'barang:kelola',
		'transaksi:baca',
		'transaksi:buat',
		'transaksi:batalkan',
		'opname:baca',
		'opname:kelola',
		'laporan:baca',
		'laporan:ekspor',
		'tutupbuku:baca',
		'tutupbuku:ajukan'
	];
	const harapan: Record<string, string[]> = {
		ADMINISTRATOR: [
			'pengguna:baca',
			'pengguna:kelola',
			'peran:kelola',
			'unit:baca',
			'unit:kelola',
			'kodefikasi:baca',
			'kodefikasi:kelola',
			'barang:baca',
			'barang:kelola',
			'audit:baca',
			'pengaturan:kelola'
		],
		PENGURUS_PENGELOLA: [...baca, 'periode:kelola', 'laporan:ekspor', 'tutupbuku:sahkan'],
		PENGURUS_PENGGUNA: pengurusUnit,
		PENGURUS_PEMBANTU: pengurusUnit,
		PIMPINAN: [
			'unit:baca',
			'barang:baca',
			'transaksi:baca',
			'opname:baca',
			'laporan:baca',
			'laporan:ekspor',
			'tutupbuku:baca',
			'tutupbuku:setujui'
		],
		AUDITOR: [...baca, 'laporan:ekspor']
	};

	const nyata = Object.fromEntries(db.data.peran.map((p) => [p.kode, [...p.hak].sort()]));

	expect(nyata).toEqual(
		Object.fromEntries(Object.entries(harapan).map(([kode, hak]) => [kode, [...hak].sort()]))
	);
});

test('pemda dengan dua SKPD, masing-masing satu kuasa pengguna', () => {
	const { unit } = db.data;
	const akar = unit.filter((u) => u.parentId === null);
	const skpd = unit.filter((u) => u.jenis === 'PENGGUNA');

	expect(akar.map((u) => u.jenis)).toEqual(['PENGELOLA']);
	expect(skpd).toHaveLength(2);
	for (const s of skpd) {
		expect(s.parentId).toBe(akar[0].id);
		expect(unit.filter((u) => u.parentId === s.id).map((u) => u.jenis)).toEqual([
			'KUASA_PENGGUNA'
		]);
	}
});

test('pohon kode berurut level dan barang berada di level 7 di bawah 1.1.7', () => {
	const { kodeBarang, barang } = db.data;
	const simpul = new Map(kodeBarang.map((k) => [k.id, k]));

	for (const k of kodeBarang) {
		const induk = k.parentId === null ? undefined : simpul.get(k.parentId);
		expect(k.level, k.kode).toBe((induk?.level ?? 0) + 1);
		if (induk) expect(k.kode.startsWith(`${induk.kode}.`), k.kode).toBe(true);
	}
	expect(kodeBarang.some((k) => k.kode === '1.1.7.01')).toBe(true);
	for (const b of barang) {
		expect(simpul.get(b.kodeBarangId)?.level, b.nama).toBe(7);
		expect(b.kode).toBe(simpul.get(b.kodeBarangId)?.kode);
		expect(b.kode.startsWith('1.1.7.')).toBe(true);
	}
});

test('barang contoh beserta satuannya', () => {
	expect(db.data.barang.map((b) => [b.nama, b.satuanDasar, b.satuan])).toEqual([
		['Kertas HVS A4 70 gram', 'rim', [{ satuan: 'box', faktor: '5.00' }]],
		['Tinta printer hitam', 'botol', []],
		['Map folder plastik', 'buah', []],
		['Pulpen', 'pcs', [{ satuan: 'box', faktor: '12.00' }]]
	]);
});

test('di browser data bertahan lewat localStorage', async () => {
	const isi = new Map<string, string>();
	vi.stubGlobal('window', {
		localStorage: {
			getItem: (kunci: string) => isi.get(kunci) ?? null,
			setItem: (kunci: string, nilai: string) => isi.set(kunci, nilai)
		}
	});

	vi.resetModules();
	const sebelum = (await import('./db.ts')).db;
	sebelum.data.sesiPenggunaId = 'p-admin';
	sebelum.simpan();

	vi.resetModules();
	const sesudah = (await import('./db.ts')).db;

	expect(sesudah.data.sesiPenggunaId).toBe('p-admin');
});

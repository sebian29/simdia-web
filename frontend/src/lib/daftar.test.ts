import { expect, test } from 'vitest';
import { GalatApi } from './api/client.ts';
import { Daftar } from './daftar.svelte.ts';

test('sebelum dimuat data null, sesudahnya berisi halaman yang diminta', async () => {
	const daftar = new Daftar(async (halaman) => ({ data: [`h${halaman}`], total: 41 }));
	expect(daftar.data).toBeNull();

	await daftar.muat(3);

	expect([daftar.data, daftar.total, daftar.halaman, daftar.memuat]).toEqual([
		['h3'],
		41,
		3,
		false
	]);
});

test('galat API disimpan, dimuat ulang menghapusnya', async () => {
	let putus = true;
	const daftar = new Daftar(async () => {
		if (putus) throw new GalatApi(0, 'TIDAK_TERHUBUNG', 'Tidak dapat menghubungi server');
		return { data: [], total: 0 };
	});

	await daftar.muat();
	expect(daftar.galat).toBe('Tidak dapat menghubungi server');

	putus = false;
	await daftar.muat();
	expect([daftar.galat, daftar.data]).toEqual(['', []]);
});

test('balasan lama yang datang terlambat diabaikan', async () => {
	const selesai: (() => void)[] = [];
	const daftar = new Daftar(
		(halaman) =>
			new Promise<{ data: number[]; total: number }>((beres) =>
				selesai.push(() => beres({ data: [halaman], total: 40 }))
			)
	);

	const lama = daftar.muat(1);
	const baru = daftar.muat(2);
	selesai[1]();
	selesai[0]();
	await Promise.all([lama, baru]);

	expect([daftar.data, daftar.halaman]).toEqual([[2], 2]);
});

test('halaman yang sudah kosong mundur ke halaman terakhir yang berisi', async () => {
	const daftar = new Daftar(async (halaman) => ({
		data: halaman === 1 ? ['a'] : [],
		total: 1
	}));

	await daftar.muat(2);

	expect([daftar.halaman, daftar.data]).toEqual([1, ['a']]);
});

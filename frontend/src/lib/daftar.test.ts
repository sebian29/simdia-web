import { expect, test } from 'vitest';
import { GalatApi } from './api/client.ts';
import { Daftar } from './daftar.svelte.ts';

test('sebelum dimuat data null, sesudahnya berisi seluruh baris', async () => {
	const daftar = new Daftar(async () => ['a', 'b']);
	expect(daftar.data).toBeNull();

	await daftar.muat();

	expect([daftar.data, daftar.memuat]).toEqual([['a', 'b'], false]);
});

test('galat API disimpan, dimuat ulang menghapusnya', async () => {
	let putus = true;
	const daftar = new Daftar(async () => {
		if (putus) throw new GalatApi(0, 'TIDAK_TERHUBUNG', 'Tidak dapat menghubungi server');
		return [];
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
		() =>
			new Promise<number[]>((beres) => {
				const nomor = selesai.length + 1;
				selesai.push(() => beres([nomor]));
			})
	);

	const lama = daftar.muat();
	const baru = daftar.muat();
	selesai[1]();
	selesai[0]();
	await Promise.all([lama, baru]);

	expect(daftar.data).toEqual([2]);
});

import { expect, test } from 'vitest';
import { contohBesar } from './contohBesar.ts';
import { db } from './db.ts';

test('data besar sekitar 100 ribu baris, konsisten, dan sama untuk acuan yang sama', () => {
	db.reset();
	const data = contohBesar(structuredClone(db.data), '2026-12-14');
	const baris = data.transaksi.reduce((a, t) => a + t.item.length, 0);
	const total =
		data.unit.length + data.kodeBarang.length + data.barang.length + data.transaksi.length + baris;

	// Penilaian FIFO berjalan di dalam contohBesar; stok yang minus akan melemparnya.
	expect(total).toBeGreaterThan(100_000);
	expect(total).toBeLessThan(110_000);
	expect(new Set(data.barang.map((b) => b.nama)).size).toBe(data.barang.length);
	expect(new Set(data.kodeBarang.map((k) => k.kode)).size).toBe(data.kodeBarang.length);
	expect(data.transaksi.at(-1)!.tanggal).toBe('2026-12-14');

	db.reset();
	const lagi = contohBesar(structuredClone(db.data), '2026-12-14');
	expect(lagi.transaksi.at(-1)).toEqual(data.transaksi.at(-1));
}, 30_000);

test('unit demo punya semester tertutup tahun lalu dengan opname yang masih sesuai', () => {
	const data = contohBesar(structuredClone(db.data), '2026-12-14');

	const siap = data.periode.filter((p) => p.tahun === 2025 && p.status === 'TERTUTUP');
	expect(siap.map((p) => `${p.unitId}:${p.semester}`)).toEqual([
		'u-dinas-a:1',
		'u-dinas-a:2',
		'u-kuasa-a:1',
		'u-kuasa-a:2'
	]);
	for (const o of data.opname) {
		expect(o.item.length).toBeGreaterThan(0);
		expect(o.item.every((i) => Number(i.qtyBuku) > 0 && i.qtyFisik === i.qtyBuku)).toBe(true);
	}
}, 60_000);

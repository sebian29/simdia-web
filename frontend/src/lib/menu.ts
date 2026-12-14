import type { NamaIkon } from './komponen/Ikon.svelte';

export type GrupMenu = 'Persediaan' | 'Data induk' | 'Administrasi';
export type MenuItem = { href: string; label: string; hak: string; grup: GrupMenu; ikon: NamaIkon };

const butir = (href: string, label: string, hak: string, grup: GrupMenu, ikon: NamaIkon) => ({
	href,
	label,
	hak,
	grup,
	ikon
});

const MENU: MenuItem[] = [
	butir('/transaksi', 'Transaksi', 'transaksi:baca', 'Persediaan', 'transaksi'),
	butir('/opname', 'Stock opname', 'opname:baca', 'Persediaan', 'opname'),
	butir('/laporan', 'Laporan', 'laporan:baca', 'Persediaan', 'laporan'),
	butir('/tutup-buku', 'Tutup buku', 'tutupbuku:baca', 'Persediaan', 'tutupBuku'),
	butir('/barang', 'Barang', 'barang:baca', 'Data induk', 'barang'),
	butir('/kodefikasi', 'Kodefikasi', 'kodefikasi:baca', 'Data induk', 'kodefikasi'),
	butir('/satuan', 'Satuan barang', 'barang:baca', 'Data induk', 'satuan'),
	butir('/unit', 'Unit kerja', 'unit:baca', 'Data induk', 'unit'),
	butir('/data', 'Ekspor & impor', 'barang:baca', 'Data induk', 'data'),
	butir('/pengguna', 'Pengguna', 'pengguna:baca', 'Administrasi', 'pengguna'),
	butir('/peran', 'Peran', 'peran:kelola', 'Administrasi', 'peran'),
	butir('/audit', 'Log audit', 'audit:baca', 'Administrasi', 'audit'),
	butir('/periode', 'Periode', 'periode:kelola', 'Administrasi', 'periode'),
	butir('/pengaturan', 'Pengaturan', 'pengaturan:kelola', 'Administrasi', 'pengaturan')
];

export function menuUntuk(hak: string[]): MenuItem[] {
	return MENU.filter((item) => hak.includes(item.hak));
}

/** Hak yang diwajibkan halaman menu dan turunannya; undefined untuk halaman yang terbuka bagi semua. */
export function hakHalaman(pathname: string): string | undefined {
	return MENU.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))?.hak;
}

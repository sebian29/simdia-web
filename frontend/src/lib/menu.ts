export type MenuItem = { href: string; label: string; hak: string };

const MENU: MenuItem[] = [
	{ href: '/transaksi', label: 'Transaksi', hak: 'transaksi:baca' },
	{ href: '/opname', label: 'Stock opname', hak: 'opname:baca' },
	{ href: '/laporan', label: 'Laporan', hak: 'laporan:baca' },
	{ href: '/barang', label: 'Barang', hak: 'barang:baca' },
	{ href: '/kodefikasi', label: 'Kodefikasi', hak: 'kodefikasi:baca' },
	{ href: '/unit', label: 'Unit kerja', hak: 'unit:baca' },
	{ href: '/pengguna', label: 'Pengguna', hak: 'pengguna:baca' },
	{ href: '/peran', label: 'Peran', hak: 'peran:kelola' },
	{ href: '/audit', label: 'Log audit', hak: 'audit:baca' },
	{ href: '/periode', label: 'Periode', hak: 'periode:kelola' }
];

export function menuUntuk(hak: string[]): MenuItem[] {
	return MENU.filter((item) => hak.includes(item.hak));
}

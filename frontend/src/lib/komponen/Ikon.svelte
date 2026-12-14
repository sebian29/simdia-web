<script module lang="ts">
	// Garis 24x24, digambar sendiri; hiasan saja, teks di sebelahnya yang dibaca.
	const JALUR = {
		tutupBuku: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3M12 14v3',
		pengaturan: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
		data: 'M8 4v12M8 4L4.5 7.5M8 4l3.5 3.5M16 20V8M16 20l-3.5-3.5M16 20l3.5-3.5',
		beranda: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
		transaksi: 'M4 8h14l-4-4M20 16H6l4 4',
		opname: 'M9 4h6v3H9zM9 5.5H5V21h14V5.5h-4M8.5 14l2.5 2.5 4.5-5',
		laporan: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
		barang: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
		kodefikasi: 'M5 4v12h6M5 9h6M11 7h8v4h-8zM11 14h8v4h-8z',
		unit: 'M4 21V4h10v17M14 9h6v12M2 21h20M7 8h4M7 12h4M7 16h4',
		pengguna: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 010 6.5M18 14c2 1 3 3 3 6',
		peran: 'M12 3l8 3v6c0 5-3.5 7.5-8 9-4.5-1.500-8-4-8-9V6zM9 12l2 2 4-4',
		audit: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.5 2',
		periode: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5',
		menu: 'M4 7h16M4 12h16M4 17h16',
		cari: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5',
		matahari: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
		bulan: 'M20 14.5A8 8 0 019.500 4 8 8 0 1020 14.5z',
		tambah: 'M12 5v14M5 12h14',
		keluar: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
		kunci: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3',
		ciut: 'M14 6l-6 6 6 6',
		unduh: 'M12 4v11M7 11l5 5 5-5M5 20h14',
		cetak: 'M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7z',
		profil: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-7 8-7s8 3 8 7',
		tampilan: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 100-4 2 2 0 000 4zM8 19a2 2 0 100-4 2 2 0 000 4z',
		tutup: 'M6 6l12 12M18 6L6 18',
		mata: 'M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
		mataTutup: 'M4 4l16 16M10 5.2A11 11 0 0112 5c6.500 0 10 7 10 7a18 18 0 01-3 4M6.500 6.500C3.500 8.500 2 12 2 12s3.500 7 10 7a11 11 0 004-.8M10 10a3 3 0 004 4',
		satuan: 'M3 8l5-5 13 13-5 5zM7 12l2-2M10 15l2-2M13 18l2-2',
		uang: 'M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6z'
	};
	export type NamaIkon = keyof typeof JALUR;
</script>

<script lang="ts">
	let { nama }: { nama: NamaIkon } = $props();
</script>

<svg
	width="20"
	height="20"
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	<path d={JALUR[nama]} />
</svg>

<style>
	svg {
		flex: none;
	}
</style>

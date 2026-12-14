/** Saring dan paginasi baris tabel di browser. */
export type Kolom<T> = {
	judul: string;
	isi: (baris: T) => string;
	/** Nilai mentah: kolomnya rata kanan dan menjadi sel angka di Excel. */
	angka?: (baris: T) => number;
	/** Saringan kolom: daftar nilai yang ada, atau rentang tanggal. */
	saring?: 'pilihan' | 'tanggal';
	/** YYYY-MM-DD untuk saringan tanggal bila `isi` berformat lain. */
	tanggal?: (baris: T) => string;
	tautan?: (baris: T) => string;
	/** Bila mengembalikan tindakan, isinya menjadi tombol yang membuka baris itu di halaman yang sama. */
	klik?: (baris: T) => (() => void) | undefined;
	/** Teks layar bila lebih ringkas dari `isi`; saringan dan ekspor tetap memakai `isi`. */
	tampil?: (baris: T) => string;
	/** Menjadikan isinya lencana status; teksnya tetap terbaca, warna hanya penguat. */
	nada?: (baris: T) => 'baik' | 'peringatan' | 'buruk' | 'netral';
	/** Daftar nilai yang tampil sebagai label terpisah; `isi` tetap dipakai untuk cari dan ekspor. */
	butir?: (baris: T) => string[];
};

export type Saringan = {
	cari: string;
	/** Judul kolom ke nilai terpilih. */
	pilihan: Record<string, string>;
	dari: string;
	sampai: string;
};

export function saringBaris<T>(
	data: T[],
	kolom: Kolom<T>[],
	saringan: Saringan,
	cariTambahan?: (baris: T) => string
): T[] {
	const kata = saringan.cari.trim().toLowerCase();
	const tanggal = kolom.find((k) => k.saring === 'tanggal');
	return data.filter((b) => {
		if (kata) {
			const teks = [...kolom.map((k) => k.isi(b)), cariTambahan?.(b) ?? ''];
			if (!teks.some((t) => t.toLowerCase().includes(kata))) return false;
		}
		if (kolom.some((k) => saringan.pilihan[k.judul] && k.isi(b) !== saringan.pilihan[k.judul])) {
			return false;
		}
		if (tanggal && (saringan.dari || saringan.sampai)) {
			const isi = (tanggal.tanggal ?? tanggal.isi)(b);
			if (saringan.dari && isi < saringan.dari) return false;
			if (saringan.sampai && isi > saringan.sampai) return false;
		}
		return true;
	});
}

export const pilihan = <T>(data: T[], kolom: Kolom<T>): string[] =>
	[...new Set(data.map(kolom.isi))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'id'));

export function potong<T>(baris: T[], halaman: number, ukuran: number) {
	const jumlahHalaman = Math.max(1, Math.ceil(baris.length / ukuran));
	const aktif = Math.min(Math.max(1, halaman), jumlahHalaman);
	return {
		baris: baris.slice((aktif - 1) * ukuran, aktif * ukuran),
		halaman: aktif,
		jumlahHalaman
	};
}

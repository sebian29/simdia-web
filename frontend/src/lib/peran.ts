/** Nama tampilan dari kode peran, misalnya PENGURUS_PENGGUNA menjadi "Pengurus Pengguna". */
export const judulPeran = (kode: string) =>
	kode
		.toLowerCase()
		.split('_')
		.map((k) => k[0].toUpperCase() + k.slice(1))
		.join(' ');

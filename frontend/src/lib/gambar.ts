/** Mengecilkan gambar unggahan di peramban, supaya yang disimpan ringan dan formatnya pasti. */
export async function kecilkan(
	berkas: File,
	sisiTerpanjang: number,
	tipe: 'image/png' | 'image/jpeg'
): Promise<string> {
	const gambar = await createImageBitmap(berkas);
	const skala = Math.min(1, sisiTerpanjang / Math.max(gambar.width, gambar.height));
	const kanvas = document.createElement('canvas');
	kanvas.width = Math.max(1, Math.round(gambar.width * skala));
	kanvas.height = Math.max(1, Math.round(gambar.height * skala));
	kanvas.getContext('2d')!.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
	return kanvas.toDataURL(tipe, 0.8);
}

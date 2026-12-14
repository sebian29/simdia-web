# SIMDIA

Sistem informasi persediaan barang pakai habis (Permendagri 47/2021). Tahap sekarang: frontend
SvelteKit dengan data tiruan. Backend belum ada.

## Menjalankan

```sh
cd frontend
npm install
PUBLIC_MOCK=1 npm run dev
```

Akun demo tampil di halaman masuk. Semua data contoh fiktif.

## Pengaturan dan tutup buku

- **Pengaturan** (akun admin): nama aplikasi, penjelasan, wilayah, logo situs, logo laporan, dan
  gambar latar halaman masuk. Logo laporan masuk ke layar, cetakan, dan PDF, tidak ke Excel.
- **Tutup buku**: Pengurus Barang unit mengajukan, Pengguna Barang menyetujui, Pengurus Barang
  Pengelola mengesahkan. Syaratnya kedua semester tahun itu sudah ditutup. Di data demo, Dinas
  Contoh A bisa langsung mencoba untuk tahun lalu.
- Susunan kolom laporan mengikuti `docs/lampiran-47-2021-laporan.md`.

## Demo di GitHub Pages

Setiap push ke `main` menjalankan `.github/workflows/pages.yml`: periksa tipe, tes unit, build
dengan data tiruan, lalu pasang. Sekali saja, atur di GitHub: **Settings > Pages > Source:
GitHub Actions**.

Data yang diubah di demo tersimpan di peramban masing-masing pengunjung, tidak dikirim ke server.

## Isi repositori

- `frontend/`: aplikasi SvelteKit
- `api/openapi.yaml`: kontrak API
- `docs/`: rancangan dan rencana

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

## Demo di GitHub Pages

Setiap push ke `main` menjalankan `.github/workflows/pages.yml`: periksa tipe, tes unit, build
dengan data tiruan, lalu pasang. Sekali saja, atur di GitHub: **Settings > Pages > Source:
GitHub Actions**.

Data yang diubah di demo tersimpan di peramban masing-masing pengunjung, tidak dikirim ke server.

## Isi repositori

- `frontend/`: aplikasi SvelteKit
- `api/openapi.yaml`: kontrak API
- `docs/`: rancangan dan rencana

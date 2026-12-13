# SIMDIA Implementation Plan (Induk)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi persediaan barang pakai habis untuk satu pemda dengan banyak SKPD, sesuai Permendagri 47/2021 dan 108/2016.

**Architecture:** SvelteKit SPA statis dan satu aplikasi Spring Boot bermodul di belakang Nginx, dengan PostgreSQL. Kontrak `api/openapi.yaml` ditulis lebih dulu; frontend memakai MSW sampai backend siap. Nilai persediaan dihitung oleh satu mesin FIFO murni yang diuji dengan vektor yang sama di TypeScript dan Java.

**Tech Stack:** Svelte 5 / SvelteKit (TypeScript, adapter-static), MSW, Vitest, Playwright; Java 21, Spring Boot 4.x (Maven), Spring Security, Spring Session JDBC, JPA, Flyway, Testcontainers; PostgreSQL 18; Docker Compose, Nginx.

**Spec:** `docs/superpowers/specs/2026-12-13-simdia-persediaan-design.md`

## Berkas rencana (kerjakan berurutan)

| Fase | Berkas | Hasil |
|---|---|---|
| 1 | `2026-12-13-simdia-01-frontend.md` | Seluruh layar berjalan dengan data tiruan |
| 2 | `2026-12-13-simdia-02-backend.md` | API asli menggantikan mock |
| 3 | `2026-12-13-simdia-03-database.md` | Data resmi termuat, pemulihan teruji |
| 4 | `2026-12-13-simdia-04-deployment.md` | Jalan di satu VPS |

## Struktur repo

```
api/openapi.yaml            kontrak
api/fixtures/*.json         vektor uji bersama TS dan Java
frontend/                   SvelteKit
backend/                    Spring Boot (paket dasar id.simdia)
deploy/                     Compose, Nginx, skrip
```

## Global Constraints

- Java 21, Spring Boot 4.x (versi GA terbaru saat scaffold), PostgreSQL.
- Nama domain, teks antarmuka, dan pesan galat berbahasa Indonesia.
- Uang `NUMERIC(18,2)`, jumlah `NUMERIC(14,2)`, di Java `BigDecimal`, pembulatan HALF_UP ke sen. Di JSON keduanya **string** desimal (`"8333.33"`). Di TypeScript dihitung sebagai bilangan bulat (sen, seperseratus) dengan `BigInt` untuk perkalian.
- Stok disimpan dalam satuan dasar. Faktor konversi disalin ke baris transaksi.
- Nilai keluar = harga beli lapisan (FIFO). Tidak ada metode rata-rata atau harga terakhir.
- Nilai perolehan = harga barang + ongkos kirim + admin + pajak + lainnya - potongan, tiap komponen disimpan terpisah.
- Untuk tiap barang dan unit: saldo awal + masuk = keluar + saldo akhir, selisih 0,00.
- Stok tidak pernah minus di tanggal mana pun.
- Transaksi tidak dihapus, hanya dibatalkan dengan alasan.
- Semester yang ditutup tidak bisa berubah nilainya.
- Hak akses diperiksa di backend pada setiap permintaan.
- Audit log hanya bisa ditambah. Password dan token tidak pernah dicatat.
- Galat API memakai `application/problem+json` (RFC 9457) dengan properti `kode` dan `errors` (peta isian ke pesan).

## Istilah dan kode bersama

**Hak:** `pengguna:baca` `pengguna:kelola` `peran:kelola` `unit:baca` `unit:kelola` `kodefikasi:baca` `kodefikasi:kelola` `barang:baca` `barang:kelola` `transaksi:baca` `transaksi:buat` `transaksi:batalkan` `opname:baca` `opname:kelola` `periode:kelola` `laporan:baca` `laporan:ekspor` `audit:baca`

| Peran | Hak |
|---|---|
| `ADMINISTRATOR` | `pengguna:*` `peran:kelola` `unit:*` `kodefikasi:*` `barang:*` `audit:baca` |
| `PENGURUS_PENGELOLA` | semua `:baca`, `periode:kelola`, `laporan:ekspor` |
| `PENGURUS_PENGGUNA`, `PENGURUS_PEMBANTU` | `unit:baca` `kodefikasi:baca` `barang:*` `transaksi:*` `opname:*` `laporan:*` |
| `PIMPINAN` | `unit:baca` `barang:baca` `transaksi:baca` `opname:baca` `laporan:*` |
| `AUDITOR` | semua `:baca`, `laporan:ekspor` |

**Jenis transaksi:** `SALDO_AWAL` `PEMBELIAN` `HIBAH` `PENGALIHAN_STATUS` `KOREKSI_TAMBAH` `PENYALURAN` `TRANSFER` `RUSAK_USANG` `PENGHAPUSAN` `KOREKSI_KURANG`. `TRANSFER` tampil sebagai pengeluaran internal di unit asal dan penerimaan internal di unit tujuan.

**Jenis biaya:** `ONGKOS_KIRIM` `ADMIN` `PAJAK` `LAINNYA` `POTONGAN` (disimpan positif, dikurangkan).

**Jenis laporan:** `penerimaan` `pengeluaran` `penyaluran` `kartu-barang` `rusak-usang` `persediaan` `berita-acara-opname`.

## Mesin penilaian (dipakai fase 1 dan 2)

Satu kali hitung mencakup **semua unit untuk satu barang**, kronologis menurut `(tanggal, urutan)`, sehingga transfer membawa harga beli tanpa hitung berantai.

```
Kejadian  { id, urutan, tanggal, unitId,
            jenis: 'MASUK' | 'KELUAR' | 'TRANSFER',
            qty,                       // satuan dasar
            nilai?,                    // MASUK: total nilai perolehan
            koreksi?,                  // MASUK dari KOREKSI_TAMBAH, dengan atau tanpa harga
            asalKejadianId?,           // MASUK koreksi dari penyaluran tertentu
            unitTujuanId? }            // TRANSFER
HasilNilai { alokasi: {kejadianId, lapisanId, qty, nilai}[],
             sisa:    {lapisanId, unitId, tanggalAsal, qty, nilai}[] }
Galat      StokKurang      { kejadianId, unitId, tersedia, diminta }  // STOK_KURANG
           KoreksiMelebihi { kejadianId }                             // KOREKSI_MELEBIHI
           HargaTidakAda   { kejadianId }                             // HARGA_TIDAK_ADA
```

Aturan:
1. Lapisan diambil terlama menurut `(tanggalAsal, urutanAsal, urutan kejadian pembentuk lapisan)`; bila masih seri (satu transfer memindahkan beberapa lapisan), urutan lapisan asal saat diambil dipertahankan. `id` lapisan = id kejadian masuk; lapisan hasil transfer = `"<idTransfer>/<idLapisanAsal>"` dan mewarisi `tanggalAsal` serta `urutanAsal`. `TRANSFER` tercatat di `alokasi` untuk unit asal.
2. Nilai diambil = `sisaNilai * qtyAmbil / sisaQty`, HALF_UP ke sen. Jika lapisan habis, ambil seluruh `sisaNilai`.
3. Harga `MASUK` tanpa pembelian.
   - Dengan `asalKejadianId`: mengambil dari alokasi kejadian itu, lapisan termuda lebih dulu, hanya bagian yang belum dikembalikan; koreksi berikutnya melanjutkan. Nilai parsial = sisa nilai alokasi x qty / sisa qty alokasi, HALF_UP. Hasilnya satu lapisan baru bertanggal koreksi. Melebihi sisa: `KOREKSI_MELEBIHI`.
   - Tanpa `nilai` dan tanpa asal: nilai penerimaan terakhir x qty / qty penerimaan itu, HALF_UP. Penerimaan terakhir dihitung **per unit**: lapisan berharga terbaru yang masuk ke unit kejadian itu sebelum kejadian, menurut `(tanggal, urutan)`, yaitu `MASUK` di unit itu yang punya `nilai` dan bukan `koreksi`, atau lapisan yang diterima lewat `TRANSFER` (nilai dan qty sebagaimana diterima; bila satu transfer membawa beberapa lapisan, yang diambil terakhir dari asalnya). `MASUK` koreksi dan `MASUK` bernilai turunan tidak dihitung, dan penerimaan di unit lain tidak berpengaruh. Bila tidak ada: `HARGA_TIDAK_ADA`.
4. Pembagian biaya dokumen: sebanding nilai harga tiap baris; bila semua 0, dibagi rata. Tiap bagian dipotong ke sen ke arah nol (bukan HALF_UP), seluruh sisa ke baris terakhir yang nilainya bukan 0 (baris terakhir bila semua 0). Potongan tidak boleh membuat nilai baris negatif. Pembagian manual harus berjumlah tepat sama dengan total.

Pembatalan transaksi ditolak bila tanpanya stok menjadi minus. Pengecualian: walaupun stok tidak minus, pembatalan juga ditolak bila membuat koreksi tambah kehilangan penyaluran asalnya (`KOREKSI_MELEBIHI`) atau sumber harganya (`HARGA_TIDAK_ADA`).

`api/fixtures/penilaian.json` memuat kasus berikut, ditambah kasus untuk tiap aturan di atas:

| Nama | Masukan | Harapan |
|---|---|---|
| `dua-harga` | masuk 10 = 520000.00; masuk 10 = 550000.00; keluar 12 | alokasi 520000.00 + 110000.00; sisa 8 = 440000.00 |
| `box-ke-pcs` | masuk 12 = 100000.00; keluar 1; keluar 5; keluar 6 | 8333.33; 41666.67; 50000.00; sisa kosong |
| `transfer-bawa-harga` | unit A masuk 10 = 520000.00; transfer 4 ke B; B keluar 4 | keluar B = 208000.00; sisa A 6 = 312000.00 |
| `koreksi-dari-penyaluran` | masuk 10 = 520000.00; keluar `k` 5; masuk 2 asal `k` | lapisan baru 2 = 104000.00 |
| `tanggal-mundur-kurang` | masuk 01-02 qty 5; keluar 01-03 qty 5; keluar 01-02 qty 1 | `StokKurang` pada keluar 01-03 |

`api/fixtures/biaya.json`: `[520000.00, 180000.00]` dengan biaya `35000.00` menjadi `[26000.00, 9000.00]`; `[100.00,100.00,100.00]` dengan `100.00` menjadi `[33.33, 33.33, 33.34]`.

## Review Focus

1. Tombol simpan diklik dua kali atau permintaan diulang: hanya satu transaksi tercatat (`Idempotency-Key`). Uji di fase 2 tugas 7.
2. Dua petugas mengeluarkan stok yang sama bersamaan: satu ditolak `STOK_KURANG`. Uji di fase 2 tugas 7.
3. Membatalkan pembelian yang stoknya sudah dipakai: ditolak dengan menyebut nomor dokumen pengeluaran yang terdampak. Uji di fase 1 tugas 6 dan fase 2 tugas 7.
4. Impor kode barang dari Excel dengan induk hilang, kode ganda, atau nol di depan yang hilang: seluruh impor ditolak dengan daftar baris bermasalah. Uji di fase 3 tugas 2.
5. Administrator terakhir dinonaktifkan atau mencabut perannya sendiri: ditolak. Uji di fase 2 tugas 3.

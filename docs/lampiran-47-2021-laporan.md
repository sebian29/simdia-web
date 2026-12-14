# App report layouts vs. Permendagri 47/2021 lampiran

## Source used

- The PDF supplied with the task has **107 pages and contains no format forms**. It is the Berita Negara print of the body text and the narrative lampiran; it names the formats (II.I.3, IV.I.10 and so on) but prints none of them. Its narrative on persediaan is on pages 61-63.
- The forms below were read from a **1315-page copy** of the same regulation published by a local government (`https://bpkad.wonogirikab.go.id/assets/produkhukum/Permendagri_Nomor_47_Tahun_2021.pdf`). A copy from `jakaset.jakarta.go.id` has the same size and page count. This is not the central JDIH file, so verify against it if formal provenance matters.
- Local file: `C:/Users/Sebian/.claude/projects/C--Users-Sebian-Documents-Projects-simdia-web/73832503-5fa3-4f35-8f05-a74723c72fd9/tool-results/webfetch-1797185241605-s2x9nt.pdf`
- Page numbers below are PDF pages, which match the printed page numbers. All forms were read from rendered page images.

## Common app behaviour (applies to every report)

- Header (`KepalaLaporan.svelte`, `laporan.ts:428-441`): kop `Pemerintah daerah` (uppercase), title, then `Unit kerja`, `Kode lokasi`, `Cakupan` (only when sub-units are included), `Periode` ("d MMMM yyyy s.d. d MMMM yyyy"). The stock card adds `Barang`, `Kode barang (NUSP)`, `Satuan`.
- Signature (`[jenis]/+page.svelte:233-241`, `ttd: unit.pejabat`): the same two blocks on every report, each `jabatan / nama / NIP`: "Pengguna Barang" (or "Pengelola Barang") and "Pengurus Barang". No place or date line, no "Mengetahui". In the mock (`mocks/db.ts:43-50`) a Kuasa Pengguna Barang unit is also labelled "Pengguna Barang".
- Headers are flat; there are no grouped headers and no column-number row. Every official table has a numbered row "(n)" under its headings.
- `Kode barang` is printed as `kode.nusp` in one column. The official forms have separate `Kode Barang` and `NUSP` columns. The petunjuk defines NUSP as the combination of kode barang and the specification sequence number, so the app's combined string corresponds to the official NUSP value.
- The API schema has no `spesifikasi nama barang`, document name, SPPB or pangkat/golongan field (searched `schema.d.ts`).

---

## 1. Buku Penerimaan Persediaan: Format II.I.3, p. 250 (petunjuk p. 251)

**Title:** `BUKU PENERIMAAN PERSEDIAAN` / `TAHUN......(1)`
**Header fields:** `Kuasa Pengguna Barang :`, `Pengguna Barang :`
**Columns:**

| No. | Dokumen: Tanggal | Dokumen: Nomor | Dokumen: Nama | Kode Barang | Nama Barang | Spesifikasi Barang: NUSP | Spesifikasi Barang: Spesifikasi Nama Barang | Jumlah | Satuan Barang | Harga Satuan (Rp) | Nilai Total (Rp) | Keterangan |

**Signature:** none. The bottom row shows "-" under Nilai Total.
**Scope (p. 62):** perolehan, pengalihan/penyerahan status penggunaan, penerimaan internal, reklasifikasi.

**App** (`laporan.ts:163-177`): No, Tanggal, Nomor dokumen, Jenis, Unit, Asal perolehan, Kode barang, Nama barang, Satuan, Jumlah, Harga satuan (Rp), Nilai (Rp), Keterangan; total row "Jumlah" on Nilai.

**Differences**
- Missing: `Dokumen: Nama`, separate `NUSP`, `Spesifikasi Nama Barang`, the `Dokumen` and `Spesifikasi Barang` groups.
- Extra: `Jenis`, `Unit`, `Asal perolehan`.
- Labels: `Satuan` should be `Satuan Barang`; `Nilai (Rp)` should be `Nilai Total (Rp)`.
- Order: `Satuan` comes before `Jumlah` in the app; officially `Jumlah` comes first.
- Header: official has year and Kuasa Pengguna Barang / Pengguna Barang; app has kop, unit, kode lokasi, date range.
- Signature: app prints two blocks; the form has none.

## 2. Buku Pengeluaran Persediaan: Format II.I.4, p. 252 (petunjuk p. 253)

**Title:** `BUKU PENGELUARAN PERSEDIAAN` / `TAHUN......(1)`
**Header fields, columns, signature:** identical to II.I.3.
**Scope (pp. 62-63):** penghapusan (pengalihan status, pemusnahan, pemindahtanganan, sebab lain), pengeluaran internal, penyaluran, reklasifikasi, rusak berat/usang.

**App** (`laporan.ts:179-183`): No, Tanggal, Nomor dokumen, Jenis, Unit, Tujuan atau penerima, Kode barang, Nama barang, Satuan, Tanggal beli, Jumlah, Harga satuan (Rp), Nilai (Rp), Keterangan.

**Differences**
- Missing: `Dokumen: Nama`, `NUSP`, `Spesifikasi Nama Barang`, group headers.
- Extra: `Jenis`, `Unit`, `Tujuan atau penerima`, `Tanggal beli`.
- Labels, order, header and signature: as in section 1.

## 3. Buku Penyaluran Persediaan: Format II.I.10, p. 264 (petunjuk p. 265)

**Title:** `BUKU PENYALURAN PERSEDIAAN` / `TAHUN........(1)`
**Header fields:** `Kuasa Pengguna Barang :`, `Pengguna Barang :`
**Columns:**

| No. | BAST: Tanggal | BAST: Nomor | Kode Barang | Nama Barang | Spesifikasi Barang: NUSP | Spesifikasi Barang: Spesifikasi Nama Barang | Jumlah | Harga Satuan (Rp) | Nilai Total (Rp) | SPPB: Tanggal | SPPB: Nomor | Penerima | Keterangan |

**Signature:** none. There is no `Satuan` column.

**App** (`laporan.ts:185-189`): No, Tanggal, Nomor dokumen, Unit, Tujuan atau penerima, Kode barang, Nama barang, Satuan, Tanggal beli, Jumlah, Harga satuan (Rp), Nilai (Rp), Keterangan.

**Differences**
- Missing: the `BAST` group (the app has one date and number pair, not identified as BAST), the `SPPB` group (date and number), `NUSP`, `Spesifikasi Nama Barang`.
- Extra: `Unit`, `Satuan`, `Tanggal beli`.
- `Tujuan atau penerima` should be `Penerima` and sits second to last, after SPPB.
- Signature: app prints two blocks; the form has none.

## 4. Kartu Barang Persediaan: Format II.I.5, p. 254 (petunjuk p. 255)

**Title:** `KARTU BARANG PERSEDIAAN` (no year or period)
**Header fields:** left `Kode Barang`, `Nama Barang`, `Satuan Barang`; right `NUSP`, `Spesifikasi Nama Barang`.
**Columns:**

| Tanggal | Masuk: Jumlah | Masuk: Harga Satuan | Masuk: Total (Rp) | Keluar: Jumlah | Keluar: Harga Satuan | Keluar: Total (Rp) | Sisa/Saldo Barang Tersedia: Jumlah | Sisa/Saldo Barang Tersedia: Harga Satuan | Sisa/Saldo Barang Tersedia: Total (Rp) |

**Signature:** none. No total row is drawn.

**App** (`laporan.ts:197-274`): No, Tanggal, Nomor dokumen, Uraian, Unit, Tanggal beli, Harga satuan (Rp), Masuk jumlah, Masuk (Rp), Keluar jumlah, Keluar (Rp), Saldo jumlah, Saldo (Rp); "Saldo awal" rows and a total row.

**Differences**
- Extra: `No`, `Nomor dokumen`, `Uraian`, `Unit`, `Tanggal beli`, total row, signature.
- Harga satuan: the app has one column; the form has one inside each of Masuk, Keluar and Saldo. The app has no saldo unit price.
- Labels: `(Rp)` columns should be `Total (Rp)`; the saldo group is `Sisa/Saldo Barang Tersedia`.
- Header: app has a single `Kode barang (NUSP)`, `Barang` (official `Nama Barang`), `Satuan` (official `Satuan Barang`); `Spesifikasi Nama Barang` is missing; `Unit kerja`, `Kode lokasi` and `Periode` are extra.
- Design point (my inference, the petunjuk does not cover it): under FIFO a saldo can hold several unit prices, so the single saldo `Harga Satuan` needs a rule, for example one saldo line per layer. Petunjuk (15) requires saldo total = jumlah x harga satuan.

## 5. Persediaan Rusak Berat atau Usang

The app's title "Daftar Persediaan Rusak Berat atau Usang" matches no single official title. There are two candidate families; the product owner has to choose.

### 5a. Daftar BMD: Format II.O.1.10, p. 545 (petunjuk p. 546) and II.O.2.10, p. 572

**Title:** `DAFTAR BMD PADA KUASA PENGGUNA BARANG` (or `... PADA PENGGUNA BARANG`) / `PERSEDIAAN RUSAK BERAT ATAU USANG` / `PROVINSI, KABUPATEN/KOTA...(1)` / `TAHUN....(2)`
**Header fields:** `Kuasa Pengguna Barang` (or `Pengguna Barang`), `Kode lokasi`
**Columns:** `Kode Barang` (split into code-level cells) | `Nama Barang` | `NUSP` | `Spesifikasi Nama Barang` | `Jumlah` | `Satuan Barang` | `Harga Satuan (Rp)` | `Nilai Total (Rp)` | `Cara Perolehan` | `Status Penggunaan` | `Keterangan`
**Rows:** subtotals by jenis, objek, rincian objek and sub rincian objek.
**Signature:** `................, ........20xx`, then `Kuasa Pengguna Barang` (or `Pengguna Barang`), name, `NIP.` (one block).
There is also a provincial/kabupaten version (II.O.4.10, listed on p. 69 of the narrative); I did not open its table.

### 5b. Laporan: Format IV.I.1 (monthly), p. 786 (petunjuk p. 787) and IV.I.2 (semester), p. 1040 (petunjuk pp. 1040-1041)

**Title:** `LAPORAN PERSEDIAAN RUSAK BERAT ATAU USANG` / `BULAN ......` (IV.I.1) or `SEMESTER ......` (IV.I.2) / `TAHUN.......`
**Header fields:** `Kuasa Pengguna Barang`, `Pengguna Barang`
**Columns:** `Kode Barang` (split) | `Nama Barang` | `NUSP` | `Spesifikasi Nama Barang` | `Jumlah` | `Satuan Barang` | `Harga Satuan (Rp)` | `Nilai Total (Rp)` | `Berita Acara Perubahan Fisik`: `Nomor`, `Tanggal` | `Keterangan`
**Signature:** place and date, `Kuasa Pengguna Barang atau Pengguna Barang`, name, `NIP.` (one block).

**App** (`laporan.ts:191-195`): No, Tanggal, Nomor dokumen, Unit, Kode barang, Nama barang, Satuan, Tanggal beli, Jumlah, Harga satuan (Rp), Nilai (Rp), Keterangan.

**Differences (against IV.I.2)**
- Missing: `NUSP`, `Spesifikasi Nama Barang`, the `Berita Acara Perubahan Fisik` group.
- Extra: `No`, `Unit`, `Tanggal beli`; `Tanggal` and `Nomor dokumen` should move into the BA group.
- Signature: one block with place and date, not two.

Related forms the app does not produce: `BERITA ACARA PERUBAHAN FISIK BMD` (II.I.11, p. 266; columns No. | Kode Barang | Nama Barang | NUSP/NIBAR | Spesifikasi Nama Barang | Jumlah | Satuan Barang | Ket.) and the rekapitulasi IV.I.3 (p. 1042) to IV.I.9.

## 6. Laporan Persediaan

Only **semester** versions were found; I found no annual laporan persediaan format in a text search of IV.I and IV.L.

### 6a. Format IV.I.10, p. 1045 (petunjuk pp. 1045-1046)

**Title:** `LAPORAN PERSEDIAAN` / `SEMESTER.....` / `TAHUN.........`
**Header fields:** `Kuasa Pengguna Barang`, `Pengguna Barang`
**Columns:** `Kode Barang` (split) | `Nama Barang` | `NUSP` | `Spesifikasi Nama Barang` | `Jumlah` | `Harga Satuan (Rp)*)` | `Nilai Total Akhir Persediaan (Rp)` | `Keterangan`
(The `*)` marker is printed; no footnote text for it appears on pp. 1045-1046.)
**Signature:** place and date, `Kuasa Pengguna Barang atau Pengguna Barang`, name, `NIP.` (one block).
This is an ending-balance listing. It has no saldo awal, masuk or keluar.

### 6b. Format IV.L.1.1, p. 1127 (the movement report)

**Title:** `LAPORAN PERSEDIAAN MUTASI TAMBAH DAN KURANG` / `MENURUT OBJEK` / `KUASA PENGGUNA BARANG ATAU PENGGUNA BARANG....` / `SEMESTER.....` / `TAHUN.....`
**Header fields:** `Provinsi`, `Kabupaten/Kota`
**Columns:** `Penggolongan dan Kodefikasi Barang`: `Kode Barang`, `Nama Barang` | `Saldo Awal` | `Nilai Mutasi Tambah (Rp)` | `Nilai Mutasi Kurang (Rp)` | `Saldo Akhir (Rp)` = (8) + (9) - (10)
**Rows:** per **objek** (code level), not per item. Values only, no quantities.
**Signature:** as 6a.

Rekapitulasi forms: IV.I.11 (p. 1047: Kode Barang, Nama Barang, Jumlah, Nilai Total Akhir Persediaan (Rp), Keterangan), IV.I.12 and IV.I.13 (not opened), and IV.L.1.2 (p. 1128: Kode Barang, Nama Barang, Saldo Akhir (Rp)).

**App** (`laporan.ts:280-335`): No, Kode barang, Nama barang, Satuan, Saldo awal jumlah, Saldo awal (Rp), Masuk jumlah, Masuk (Rp), Keluar jumlah, Keluar (Rp), Saldo akhir jumlah, Saldo akhir (Rp).

**Differences**
- The app is a per-item hybrid of 6a and 6b and matches neither.
- Against IV.I.10: missing `NUSP`, `Spesifikasi Nama Barang`, `Harga Satuan (Rp)`, `Keterangan`; extra all saldo awal, masuk and keluar columns, `No`, `Satuan`.
- Against IV.L.1.1: it groups per item instead of per objek, adds quantity columns, and labels `Masuk/Keluar (Rp)` instead of `Nilai Mutasi Tambah/Kurang (Rp)`.
- Signature: one block with place and date, not two.

## 7. Berita Acara Stock Opname: Format IV.I.18, p. 1050 (petunjuk p. 1051), attachment p. 1052 (petunjuk p. 1053)

**Title:** `KOP SURAT` / `BERITA ACARA INVENTARISASI FISIK PERSEDIAAN (STOCK OPNAME)` / `Nomor :`
**Body:** "Pada hari ini... tanggal... bulan... tahun... bertempat di..., yang bertanda tangan dibawah ini :" then two persons, each `Nama`, `NIP`, `Pangkat/Gol`, `Jabatan`; "Telah melakukan pemeriksaan fisik berupa barang persediaan pada unit... sebagai berikut dengan:"
**Columns:** `No.` | `Kode Barang` | `Nama Barang` | `Jumlah` | `Nilai (Rp)` | `Ket.`; footer row `Jumlah` with the value under Nilai.
(Petunjuk (21) says that footer is the "sisa/saldo jumlah barang" although it sits in the Nilai column; this is an inconsistency in the source.)
**Signatures:** left: the other officer involved, name, NIP. Right: `Pengurus Barang Pembantu/Pengurus Barang`, name, NIP. Centre below: `Mengetahui,` `Kuasa Pengguna Barang atau Pengguna Barang`, name, NIP.

**Attachment:** `Lampiran : BA Inventarisasi Fisik Persediaan (stock opname)`, `Tanggal`, `Nomor`; `Kode Barang`, `Nama Barang` (one sheet per kode barang)
**Columns:** `No.` | `NUSP` | `Spesifikasi Nama Barang` | `Jumlah` | `Satuan` | `Harga Satuan (Rp)*)` | `Nilai Total (Rp)`; footer `JUMLAH`.
**Signatures:** same three parties; the right block also has place and date.

**App** (`laporan.ts:337-379`): No, Nomor berita acara, Tanggal, Unit, Kode barang, Nama barang, Satuan, Stok buku jumlah, Fisik jumlah, Selisih jumlah, Keterangan (Lebih/Kurang/Sesuai); no total; several BA in one table by period.

**Differences**
- Structure: officially one document per opname with narrative, officer identities and an attachment. The app is a cross-period recap table.
- Missing: `Nilai (Rp)` and its total, `NUSP` and `Spesifikasi Nama Barang` with `Harga Satuan` and `Nilai Total` (attachment), kop surat, narrative, Pangkat/Gol, third signatory, "Mengetahui", place and date.
- Extra: `Stok buku jumlah`, `Fisik jumlah`, `Selisih jumlah` (the official form records only the counted quantity and its value), `Nomor berita acara`, `Tanggal`, `Unit` as columns.

---

## Coverage and limits

- Found and read: II.I.3, II.I.4, II.I.5, II.I.10, II.I.11, II.O.1.10, II.O.2.10, IV.I.1, IV.I.2, IV.I.3, IV.I.10, IV.I.11, IV.I.18 with attachment, IV.L.1.1, IV.L.1.2.
- Seen or located but not compared: II.I.1 (p. 245) and II.I.6 to II.I.9 (pp. 256-263), which are source documents the app does not report; II.I.2 (p. 248, input form for rusak/usang).
- Located by page text only, table not opened: IV.I.4, IV.I.5 (pp. 1043-1044), IV.I.12, IV.I.13 (pp. 1048-1049), IV.I.6-9 and 14-17 (pp. 1237-1244), IV.L.1.3, IV.L.1.4 (pp. 1281-1282), II.O.4.10 (around p. 645).
- Code references use `frontend/src/mocks/handlers/laporan.ts`. These are mock layouts; a real backend or PDF/Excel export (currently 501) is outside this comparison.

## 8. Rekapitulasi per unit kerja (ditambahkan 2026-12-14)

Dipakai: **Format IV.I.17, p. 1244**, `REKAPITULASI PERSEDIAAN / MENURUT JENIS / PROVINSI, KABUPATEN/KOTA / SEMESTER / TAHUN`.
Kolom: `No` | `Nama Pengguna Barang` | `Kode Barang` | `Nama Barang` | `Jumlah` | `Nilai Total (Rp)`; tanpa tanda tangan.
Halaman ini dibaca sebagai teks (`pdftotext`), bukan gambar, jadi tata letak selnya belum dicocokkan secara visual.

Penyesuaian aplikasi:
- Tingkat urusan, bidang, dan sub satuan kerja tidak ada di lampiran; hanya judul kolom unit yang berbeda.
- Baris `Jumlah` ditambahkan.
- `Jumlah` menjumlahkan seluruh barang dalam satuan dasarnya masing-masing.
- Rekap yang tidak mencakup seluruh pemda diberi baris judul nama unit.

### Semua tingkat (berjenjang)

Pilihan ini tidak ada di lampiran. Kolomnya sama dengan IV.I.17, dengan satu kolom unit berisi urusan, bidang, Pengguna Barang, dan sub satuan kerja.
Tiap baris berada di bawah induknya dan bernomor 1, 1.1, 1.1.1, 1.1.1.1. Nilai induk sudah memuat seluruh turunannya, sehingga baris Jumlah hanya menjumlahkan baris urusan (dan unit puncak bila menyimpan persediaan sendiri).
OPD yang punya sub satuan kerja ditulis lagi sebagai anak pertamanya, berisi persediaan OPD itu sendiri.

# SIMDIA Fase 3: Pematangan Database

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Skema kokoh, data resmi termuat, pencadangan dan pemulihan terbukti.

**Spec:** `docs/superpowers/specs/2026-12-13-simdia-persediaan-design.md`. Baca juga berkas induk. Tabel sudah dibuat oleh migrasi `V1` sampai `V6` pada fase 2.

**Peta tabel:**

```
unit_kerja(parent_id→unit_kerja)      kode_barang(parent_id→kode_barang)
pengguna ─< pengguna_peran >─ peran ─< peran_hak >─ hak
                  └→ unit_kerja
kode_barang ─< barang ─< barang_satuan
transaksi ─< transaksi_item ─→ barang
transaksi ─< biaya_perolehan
transaksi_item ─< lapisan_stok ─< alokasi_keluar ─→ transaksi_item
opname ─< opname_item        periode(unit, tahun, semester)
audit_log
```

---

### Task 1: Constraint dan indeks

**Files:**
- Create: `backend/src/main/resources/db/migration/V7__constraint_indeks.sql`
- Test: `backend/src/test/java/id/simdia/SkemaTest.java`

- [ ] **Step 1:** Uji dengan SQL langsung; tiap penyisipan harus gagal: `qtyNolDitolak`, `nilaiNegatifDitolak`, `sisaLapisanNegatifDitolak`, `indukDiriSendiriDitolak`, `kodeBarangGandaDitolak`, `periodeGandaDitolak`, `hapusBarisBertransaksiDitolak`. Dan dua yang harus **berhasil**: `biayaDibagiNegatifDiterima` (potongan lebih besar dari biaya) dan `opnameDenganJumlahNolDiterima`.
  Batas `CHECK`: `transaksi_item.qty > 0`, `nilai_harga >= 0`, `nilai >= 0`, tetapi `biaya_dibagi` boleh negatif; `opname_item.qty_buku >= 0` dan `qty_fisik >= 0` (nol sah, `NULL` selama belum dihitung); `opname.status` memuat `BATAL`.
- [ ] **Step 2:** FAIL → tulis `CHECK`, `UNIQUE`, `FOREIGN KEY ... ON DELETE RESTRICT`. Indeks: `unit_kerja(parent_id)`, `kode_barang(parent_id)`, `kode_barang(kode)`, `transaksi(unit_id, tanggal)`, `transaksi_item(barang_id)`, `lapisan_stok(unit_id, barang_id)`, `audit_log(waktu)`, trigram pada `barang.nama` dan `kode_barang.nama`.
- [ ] **Step 3:** PASS. Commit `feat(db): constraint dan indeks`

### Task 2: Impor data resmi

**Files:**
- Create: `backend/src/main/java/id/simdia/impor/{ImporKodeBarang.java,ImporUnit.java,ImporSaldoAwal.java,HasilImpor.java,ImporController.java}`, `docs/templat/{kode-barang,unit,saldo-awal}.xlsx`
- Test: `backend/src/test/java/id/simdia/impor/ImporTest.java`

**Interfaces:**
- Produces: `record HasilImpor(int berhasil, List<BarisSalah> salah)`, `record BarisSalah(int baris, String pesan)`

- [ ] **Step 1:** Uji: `indukHilangMenolakSeluruhBerkas`; `kodeGandaDilaporkanPerBaris`; `kodeBertipeAngkaDitolakDenganPetunjuk`; `imporUlangBerkasSamaTidakMenggandakan`; `saldoAwalMembentukLapisanDanDikonversi`.
- [ ] **Step 2:** FAIL → implementasi dengan Apache POI, semua-atau-tidak, lewat service yang sama dengan API (jadi tervalidasi dan teraudit). Kolom templat: kode barang `kode,nama`; unit `kodeLokasi,kodeLokasiInduk,jenis,nama,punyaGudang`; saldo awal `kodeLokasi,kodeBarang,spesifikasi,satuanDasar,qty,hargaSatuan,nomorDokumen,tanggal`.
- [ ] **Step 3:** PASS. Tambahkan tombol unggah dan daftar baris salah di halaman kodefikasi, unit, dan transaksi (saldo awal). Commit `feat(db): impor data resmi`
- [ ] **Step 4:** Minta pemda: daftar kode 108/2016 beserta pemutakhirannya dan tambahan dari keputusan kepala daerah, struktur unit, saldo awal hasil opname. Muat ke staging dan minta BPKAD memeriksa total saldo awal.

### Task 3: Uji beban

**Files:**
- Create: `backend/src/test/java/id/simdia/beban/BuatDataBeban.java`, `docs/uji-beban.md`

- [ ] **Step 1:** Bangkitkan 100 unit, 2.000 barang, 200.000 baris transaksi setahun.
- [ ] **Step 2:** Ukur: simpan transaksi < 1 detik, daftar < 500 ms, laporan persediaan satu SKPD < 5 detik, rekap pemda < 30 detik (target usulan). Catat hasil dan `EXPLAIN (ANALYZE, BUFFERS)` kueri terlambat di `docs/uji-beban.md`.
- [ ] **Step 3:** Bila target gagal, perbaiki dan ukur ulang. Untuk hitung ulang barang yang berat, mulai replay dari keadaan lapisan pada penutupan semester terakhir.
- [ ] **Step 4:** Commit `test(db): uji beban`

### Task 4: Pencadangan dan pemulihan

**Files:**
- Create: `deploy/skrip/{cadangkan.sh,pulihkan.sh,uji-pemulihan.sh}`

- [ ] **Step 1:** `cadangkan.sh`: `pg_dump -Fc` ke `/var/backups/simdia/simdia-YYYYMMDD-HHMM.dump`, salin ke luar server dengan `rclone` (tujuan dari `.env`), hapus yang lebih tua dari 30 hari, keluar bukan nol bila gagal. `pulihkan.sh <berkas>`: pulihkan ke database kosong.
- [ ] **Step 2:** `uji-pemulihan.sh` memulihkan cadangan terbaru ke kontainer sementara dan membandingkan jumlah baris `transaksi` dan `audit_log` serta total `lapisan_stok.sisa_nilai`.
- [ ] **Step 3:** Jalankan terhadap data beban; harapan: keluar 0 dan ketiga angka sama.
- [ ] **Step 4:** Commit `feat(ops): cadangan dan pemulihan`

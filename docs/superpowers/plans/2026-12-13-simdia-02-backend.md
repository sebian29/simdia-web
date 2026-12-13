# SIMDIA Fase 2: Backend

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** API asli sesuai `api/openapi.yaml`, menggantikan mock modul demi modul.

**Architecture:** Satu aplikasi Spring Boot, satu paket per modul di bawah `id.simdia`. Skema dibuat per modul lewat Flyway. Pemeriksaan hak dan cakupan unit ada di lapisan service.

**Tech Stack:** Java 21, Spring Boot 4.x, Maven, Spring Security, Spring Session JDBC, Spring Data JPA, Flyway, Testcontainers, OpenPDF, Apache POI.

**Spec:** `docs/superpowers/specs/2026-12-13-simdia-persediaan-design.md`. Baca juga berkas induk `2026-12-13-simdia-00-induk.md`.

Perintah dari `backend/`. Uji: `./mvnw test -Dtest=NamaTest`. Semua uji integrasi turunan `UjiIntegrasi` (PostgreSQL asli, `MockMvc`). Di akhir setiap tugas, hapus handler MSW modul itu dari `frontend/src/mocks/aktif.ts` (dipakai saat `PUBLIC_MOCK=parsial`), lalu jalankan spec Playwright modul itu terhadap backend.

Kontrak (`api/openapi.yaml`) dan data tiruan (`frontend/src/mocks/`) adalah acuan perilaku. Kode `R..` di bawah merujuk keputusan fase 1 yang harus ikut dipenuhi backend.

Catatan Spring Boot 4: periksa nama starter di start.spring.io (web menjadi `spring-boot-starter-webmvc`, Flyway dan Session punya starter sendiri), Jackson memakai paket `tools.jackson`, dan Testcontainers 2 mengganti nama artefak.

---

### Task 1: Kerangka, galat, dan database uji

**Files:**
- Create: `pom.xml`, `src/main/java/id/simdia/SimdiaApplication.java`, `.../umum/{Galat.java,PenanganGalat.java,Halaman.java}`, `src/main/resources/application.yml`, `deploy/db/init-role.sh`, `deploy/compose.dev.yaml`, `src/test/java/id/simdia/UjiIntegrasi.java`, `frontend/src/mocks/aktif.ts`, `frontend/vite.config.ts` (proxy `/api` ke `localhost:8080`)
- Test: `.../umum/PenangananGalatTest.java`

**Interfaces:**
- Produces: `class Galat extends RuntimeException { Galat(HttpStatus status, String kode, String detail, Map<String,String> errors) }`; `record Halaman<T>(List<T> data, long total)`; dua peran database: `simdia_owner` (Flyway) dan `simdia_app` (aplikasi).

- [ ] **Step 1:** Scaffold Maven (webmvc, validation, security, data-jpa, flyway, session-jdbc, actuator, mail, postgresql, testcontainers). `init-role.sh` membuat kedua peran dan memberi `simdia_app` hak DML lewat `ALTER DEFAULT PRIVILEGES`. `compose.dev.yaml`: `postgres:18` dengan skrip itu, dan Mailpit untuk email.
- [ ] **Step 2:** Uji

```java
@Test void galatMenjadiProblemJson() {
  // GET endpoint uji yang melempar new Galat(CONFLICT,"STOK_KURANG","Stok tidak cukup",Map.of())
  // harap: status 409, content-type application/problem+json, $.kode == "STOK_KURANG"
}
@Test void validasiMengisiPetaErrors() {
  // POST body tidak sah -> 400, $.kode == "VALIDASI", $.errors.nama ada
}
```

- [ ] **Step 3:** Jalankan → FAIL. Implementasi `PenanganGalat` (`@RestControllerAdvice`, `ProblemDetail`). Jalankan → PASS.
- [ ] **Step 4:** `PUBLIC_MOCK=parsial` di frontend (sekarang hanya `1` yang dikenal): `hooks.client.ts` menyalakan worker dengan handler dari `mocks/aktif.ts`; `tiruan()` di `vite.config.ts` menyajikan dan menulis service worker untuk `1` maupun `parsial`, dan **menolak build produksi untuk keduanya**. Pakai perbandingan literal `import.meta.env.PUBLIC_MOCK` supaya chunk tiruan tidak ikut ditulis. Uji: `PUBLIC_MOCK=parsial npm run build` gagal; build tanpa `PUBLIC_MOCK` tidak memuat `mockServiceWorker.js` maupun data contoh.
- [ ] **Step 5:** Commit `feat(be): kerangka dan penanganan galat`

### Task 2: Autentikasi

**Files:**
- Create: `.../auth/{Pengguna.java,AuthController.java,AuthService.java,KeamananConfig.java,ResetToken.java}`, `db/migration/V1__auth.sql` (memuat juga tabel `unit_kerja`, karena pendaftaran membutuhkan unit), `.../auth/PublikUnitController.java`
- Test: `.../auth/AuthTest.java`

**Interfaces:**
- Produces: `record PenggunaAktif(UUID id, String nama)` sebagai principal; status pengguna `MENUNGGU|AKTIF|DITOLAK|NONAKTIF`; `AuthService.cabutSesi(UUID penggunaId)`

- [ ] **Step 1:** Uji (nama = perilaku):
  - `daftarMembuatAkunMenunggu` dan login-nya 403 `MENUNGGU_PERSETUJUAN`
  - `loginBerhasilMemberiCookieHttpOnlySecureSameSiteLax`
  - `passwordSalahDanEmailTakDikenalMemberiBalasanSama` (401 `KREDENSIAL_SALAH`)
  - `percobaanKeenamDalamLimaBelasMenitDitolak429`
  - `postTanpaCsrfDitolak403`
  - `daftarUnitPublikHanyaMemberiIdDanNama`
  - `daftarUnitPublikHanyaUnitYangAktifSampaiPuncak` (`GET /api/publik/unit`; unit di bawah induk nonaktif juga ditolak saat daftar)
  - `gantiPasswordDenganPasswordLamaDitolak400` (R20)
  - `resetDenganPasswordYangSamaDitolakDanTokenTetapBerlaku` (R21)
  - `wajibGantiPasswordMemblokirEndpointLain` (403 `WAJIB_GANTI_PASSWORD`)
  - `lupaPasswordSelalu202`
  - `tokenResetSekaliPakaiDanKedaluwarsa30Menit`
  - `resetMencabutSemuaSesi`
- [ ] **Step 2:** FAIL → implementasi. Password `DelegatingPasswordEncoder` (bcrypt), minimal 12 karakter, NIP 18 digit. CSRF cookie-to-header untuk SPA (`XSRF-TOKEN` / `X-XSRF-TOKEN`). Token reset 32 byte acak, disimpan sebagai SHA-256. Hitungan percobaan disimpan di tabel. Sesi Spring Session JDBC, kedaluwarsa 30 menit tidak aktif.
- [ ] **Step 3:** PASS. Commit `feat(be): autentikasi`

### Task 3: Unit kerja dan ACL

**Files:**
- Create: `.../unit/{Unit.java,UnitRepository.java,UnitService.java,UnitController.java}`, `.../acl/{Peran.java,Akses.java,PenggunaController.java,PeranController.java,AdminAwal.java}`, `V2__unit_acl.sql`
- Test: `.../unit/UnitTest.java`, `.../acl/AksesTest.java`

**Interfaces:**
- Produces:
  - `Set<UUID> UnitRepository.turunan(UUID akar)` (`WITH RECURSIVE`, termasuk akar)
  - `void Akses.wajib(String hak)`; `void Akses.wajib(String hak, UUID unitId)`; `Set<UUID> Akses.unitDiizinkan(String hak)`

- [ ] **Step 1:** Uji:
  - `indukDariTurunanSendiriDitolak` (422 `SIKLUS`)
  - `pembantuTidakMelihatUnitLain` (daftar unit tersaring; menulis ke unit lain 403. Tidak ada `GET /api/unit/{id}`)
  - `pemberiHanyaMemberiPeranYangHakAdministratifnyaIaMiliki` dan `adminPusatBolehMemberiPeranApaPun` (R25)
  - `akunBerhakAdministratifLebihTinggiTidakBisaDikelola` (R25)
  - `hakPusatHanyaBerlakuDiUnitPuncak` (`peran:kelola`, `audit:baca`, `kodefikasi:kelola`; R27)
  - `peranDiUnitNonaktifAtauDiBawahnyaTidakMemberiHak` (R28)
  - `menonaktifkanUnitYangMencabutHakSendiriDitolak` (422 `MENGUNCI_DIRI`)
  - `duaAdminSalingMenonaktifkanBersamaanSatuDitolak` (dua thread, 422 `ADMIN_TERAKHIR`)
  - `peranAdministratorTidakBisaKehilanganHakKelola` (422 `ADMIN_TERAKHIR`)
  - `penggunaSkpdMencakupSeluruhTurunan`
  - `hakTanpaPeranDitolak403`
  - `setujuiAkunHanyaOlehAdminYangCakupannyaMeliputiUnit`
  - `adminTerakhirTidakBisaDinonaktifkanAtauDicabut` (422 `ADMIN_TERAKHIR`)
  - `adminAwalDibuatSekaliDanWajibGantiPassword`
  - `nonaktifkanAkunMencabutSesinya`
- [ ] **Step 2:** FAIL → implementasi. Seed enam peran sesuai matriks induk di migrasi. `AdminAwal` membaca `SIMDIA_ADMIN_EMAIL` dan `SIMDIA_ADMIN_PASSWORD`. Simpul bertransaksi hanya dinonaktifkan. `Akses` adalah satu-satunya tempat hak efektif dihitung (aturan hak pusat dan unit nonaktif berlaku di sana). Pemeriksaan administrator terakhir mengunci baris peran `ADMINISTRATOR` (`SELECT ... FOR UPDATE`) sebelum menghitung, dalam transaksi yang sama dengan perubahannya.
- [ ] **Step 3:** PASS. Commit `feat(be): unit kerja dan ACL`

### Task 4: Audit log

**Files:**
- Create: `.../audit/{AuditLog.java,Audit.java,AuditController.java}`, `V3__audit.sql`
- Test: `.../audit/AuditTest.java`

**Interfaces:**
- Produces: `void Audit.catat(String aksi, String objek, Object objekId, Object sebelum, Object sesudah)` (ikut transaksi pemanggil; pelaku dan IP diambil dari konteks)

- [ ] **Step 1:** Uji: `perubahanUnitTercatatSebelumDanSesudah`; `loginGagalTercatat`; `passwordDanTokenTidakPernahTersimpan`; `akunAplikasiTidakBisaUpdateAtauDeleteAudit` (harap `SQLException` hak akses); `tanpaHakAuditDitolak`; `auditHanyaUntukCakupanPuncak`; `filterTanggalMemakaiAsiaJakarta`.
- [ ] **Step 2:** FAIL → implementasi. `V3` mencabut `UPDATE, DELETE, TRUNCATE` dari `simdia_app`. Pasang `catat` pada auth, ACL, unit.
- [ ] **Step 3:** PASS. Commit `feat(be): audit log`

### Task 5: Kodefikasi dan barang

**Files:**
- Create: `.../barang/{KodeBarang.java,Barang.java,BarangSatuan.java,KodeBarangController.java,BarangController.java,BarangService.java}`, `V4__barang.sql`
- Test: `.../barang/BarangTest.java`

**Interfaces:**
- Produces: `BigDecimal BarangService.faktor(UUID barangId, String satuan)` (satuan dasar = 1; tak dikenal → 422 `SATUAN_TIDAK_DIKENAL`)

- [ ] **Step 1:** Uji: `kodeGandaDitolak`; `levelAnakHarusIndukTambahSatu`; `barangHanyaDiBawahLevel7Persediaan`; `nuspBerurutPerKodeBarang`; `faktorNolAtauNegatifDitolak`; `satuanDasarTidakBisaDiubahSetelahAdaTransaksi`; `barangBertransaksiHanyaDiubahPemegangHakDiUnitPuncak` (403; transaksi batal juga dihitung; `Barang.bolehUbah` sesuai pemanggil; R38); `kodeBarangHanyaDikelolaDiUnitPuncak` (R27). Lengkapi asersi yang butuh transaksi pada Task 7.
- [ ] **Step 2:** FAIL → implementasi. **Step 3:** PASS. Commit `feat(be): kodefikasi dan barang`

### Task 6: Mesin penilaian

**Files:**
- Create: `.../transaksi/penilaian/{Kejadian.java,HasilNilai.java,Penilai.java,PembagiBiaya.java,StokKurang.java}`
- Test: `.../transaksi/penilaian/PenilaiTest.java`

**Interfaces:**
- Produces: `static HasilNilai Penilai.nilai(List<Kejadian> kejadian)`; `static List<BigDecimal> PembagiBiaya.bagi(List<BigDecimal> nilaiBaris, BigDecimal biaya)`. Field record sama dengan tipe di berkas induk. Tanpa Spring, tanpa database.

- [ ] **Step 1:** `@ParameterizedTest` membaca `../api/fixtures/penilaian.json` dan `biaya.json`; bandingkan dengan `isEqualByComparingTo`. Tambah `acak1000RangkaianSelaluSeimbang`: rangkaian acak dengan seed tetap, total masuk = total alokasi keluar + total sisa. Fixture `harga-terakhir-*` dan `harga-tidak-ada-di-unit` menguji bahwa harga terakhir dihitung per unit, termasuk dari transfer masuk (R37).
- [ ] **Step 2:** FAIL → implementasi sesuai aturan induk. **Step 3:** PASS. Commit `feat(be): mesin penilaian FIFO`

### Task 7: Transaksi

**Files:**
- Create: `.../transaksi/{Transaksi.java,TransaksiItem.java,BiayaPerolehan.java,LapisanStok.java,AlokasiKeluar.java,TransaksiService.java,TransaksiController.java,StokController.java}`, `V5__transaksi.sql`
- Test: `.../transaksi/TransaksiTest.java`

**Interfaces:**
- Consumes: `Penilai.nilai`, `PembagiBiaya.bagi`, `Akses.wajib`, `Audit.catat`, `BarangService.faktor`
- Produces: `Transaksi buat(TransaksiInput in, String kunciIdempoten)`; `void batalkan(UUID id, String alasan)`; `void batalkanBanyak(List<UUID> ids, String alasan)` (semua atau tidak sama sekali, dipakai pembatalan opname); `void hitungUlang(UUID barangId)`; `interface PenjagaPeriode { List<PeriodeUnit> tertutup(); }` (`record PeriodeUnit(UUID unitId, int tahun, int semester)`) dengan implementasi sementara daftar kosong

- [ ] **Step 1:** Uji:
  - `pembelianBoxDenganBiayaLaluKeluarPcs` (angka kasus `box-ke-pcs`)
  - `kunciIdempotenSamaHanyaSatuTransaksi`
  - `duaPengeluaranBersamaanSatuDitolak` (dua thread, stok cukup untuk satu → satu 201, satu 409 `STOK_KURANG`)
  - `batalPembelianTerpakaiDitolakDenganNomorDokumen`
  - `tanggalMundurMenghitungUlangAlokasi`
  - `transferMencatatDuaSisiDenganNilaiSama`
  - `biayaManualTidakSamaTotalDitolak`
  - `tulisKeUnitLainDitolak403`
  - `faktorTersimpanTidakBerubahSaatMasterDiubah`
  - `kunciIdempotenSamaIsiBedaDitolak422` (simpan hash isi permintaan; tambahkan `kode`-nya ke kontrak)
  - `pembagianManualHarusSetandaDanSamaDenganTotalBersih` (R29)
  - `unitAsalNonaktifAtauTanggalMasaDepanDitolak` (hari ini menurut Asia/Jakarta; nomor dokumen ganda dibolehkan; R30)
  - `batalYangMenghilangkanSumberKoreksiDitolak` (`KOREKSI_MELEBIHI`, `HARGA_TIDAK_ADA`; R31)
  - `koreksiOpnameTidakBisaDibatalkanSendiri` (422 `KOREKSI_OPNAME`; R32)
  - `hargaTerakhirDiambilDariUnitItuSaja` (R37)
  - `pesanGalatTidakMenyebutDokumenDiLuarCakupan` (`STOK_KURANG`, `HARGA_TIDAK_ADA`, `KOREKSI_MELEBIHI`, pembatalan: "dokumen di unit lain", tanpa nomor, tanggal, atau jumlah)
  - `sisaLapisanDiAwalDanAkhirSemesterTertutupTidakBolehBerubah` (tanggal mundur, pembatalan, dan transfer masuk)
- [ ] **Step 2:** FAIL → implementasi. `buat` dan `batalkan`: satu transaksi database, kunci `pg_advisory_xact_lock(hashtextextended(barangId::text, 0))` untuk tiap barang dalam urutan id, muat semua kejadian aktif barang itu, `Penilai.nilai`, tulis ulang `lapisan_stok` dan `alokasi_keluar`. Kunci advisory periode (satu kunci global) diambil lebih dulu secara *shared* (`pg_advisory_xact_lock_shared`), baru kunci barang. Penjagaan periode bukan hanya tanggal dokumen: untuk tiap semester tertutup, bandingkan sebelum dan sesudah hitung ulang atas (a) sisa lapisan unit itu di awal semester, (b) di akhir semester, dan (c) nilai dan alokasi dokumen bertanggal di dalamnya, termasuk `TRANSFER` yang masuk ke unit itu. Berbeda → 409 `PERIODE_TERTUTUP`; `detail` hanya menyebut unit dalam cakupan pemanggil (R34). Acuan: bagian Periode di `openapi.yaml` dan `frontend/src/mocks/penjaga.ts`. `urutan` dari sequence. `kunci_idempoten` unik per pengguna. `TRANSFER` mewajibkan hak di unit asal; unit tujuan harus aktif.
- [ ] **Step 3:** PASS. Commit `feat(be): transaksi persediaan`

### Task 8: Stock opname dan periode

**Files:**
- Create: `.../opname/{Opname.java,OpnameItem.java,Periode.java,OpnameService.java,PeriodeService.java,OpnameController.java,PeriodeController.java}`, `V6__opname_periode.sql`
- Test: `.../opname/OpnameTest.java`

**Interfaces:**
- Consumes: `TransaksiService.buat`, `TransaksiService.batalkanBanyak`, `PenjagaPeriode` (diimplementasi `PeriodeService`, menggantikan yang sementara)

- [ ] **Step 1:** Uji: `sahkanMembuatKoreksiSesuaiSelisih`; `opnameSahTidakBisaDiubah`; `tutupTanpaOpnameSahDitolak`; `transaksiDiPeriodeTertutupDitolak`; `batalDiPeriodeTertutupDitolak`; `bukaPeriodeWajibAlasanDanTercatat`; `hanyaPengelolaBisaTutup`; dan:
  - `tutupSebelumSemesterBerakhirDitolak` (422 `SEMESTER_BELUM_BERAKHIR`, Asia/Jakarta; R33)
  - `penutupanPerUnitDanPesanTidakMenyebutUnitLain` (R34)
  - `kelebihanDenganAsalPenyaluranDinilaiHargaAslinya` (`asalItemId`; R35)
  - `tutupDenganOpnameUsangDitolak` (422 `OPNAME_USANG`; semua barang berstok pada tanggal opname atau akhir semester tercantum dan buku = fisik; opname baru menggantikan yang usang atau draf; R36)
  - `batalkanOpnameMembatalkanSemuaKoreksinyaSekaligus` dan `batalkanOpnameDitolakUtuhBilaStokMenjadiMinus` (R39)
  - `batalkanOpnameHanyaYangSahDiSemesterTerbukaDenganAlasan` (hak `opname:kelola` di unit itu; tercatat di audit; R39)
  - `opnameBatalTidakMemenuhiTutupDanBisaDiganti` (R39)
  - `tutupBersamaanDenganTransaksiTanggalMundurTidakLolos` dan `sahkanBersamaanDenganTransaksiTanggalMundurTidakLolos` (dua thread)
- [ ] **Step 2:** FAIL → implementasi. Semester I = 1 Januari sampai 30 Juni, II = 1 Juli sampai 31 Desember. Pengesahan wajib `nomorBa`; koreksi bertanggal tanggal opname. Status `DRAF|SAH|BATAL`; `POST /api/opname/{id}/batalkan {alasan}`. `tutup`, `buka`, `sahkan`, dan `batalkan` opname mengambil kunci advisory periode secara eksklusif (`pg_advisory_xact_lock`) sebelum membaca stok, sehingga tidak ada tulisan bertanggal mundur yang menyelip antara pemeriksaan dan commit.
- [ ] **Step 3:** PASS. Commit `feat(be): stock opname dan periode`

### Task 9: Laporan dan ekspor

**Files:**
- Create: `.../laporan/{LaporanService.java,LaporanController.java,EksporPdf.java,EksporExcel.java,TabelLaporan.java}`
- Test: `.../laporan/LaporanTest.java`

**Interfaces:**
- Produces: `record TabelLaporan(String judul, Map<String,String> kepala, List<String> kolom, List<List<String>> baris, List<String> total, List<Pejabat> ttd)` yang dipakai JSON, PDF, dan Excel

- [ ] **Step 1:** Uji: `persediaanSeimbangPerBarangDanTotal`; `saldoAwalSemesterDuaSamaDenganSaldoAkhirSemesterSatu`; `rekapSkpdMencakupTurunan`; `unitDiLuarCakupanDitolak`; `pdfDanExcelMemuatTotalYangSama` (baca kembali dengan OpenPDF dan POI); `eksporTercatatDiAudit`; `beritaAcaraHanyaMemuatOpnameSah` (BATAL tidak ikut; R39).
- [ ] **Step 2:** FAIL → implementasi. Untuk PDF baca `../ejs-pdf-engine/README.md`; pakai pustaka itu bila mendukung tabel bebas, A4 landscape, dan blok tanda tangan, jika tidak pakai OpenPDF langsung. Sel Excel angka bertipe numerik; teks berawalan `= + - @` diberi awalan `'`.
- [ ] **Step 3:** PASS. Commit `feat(be): laporan dan ekspor`

### Gerbang fase 2

- [ ] `./mvnw verify` hijau.
- [ ] Frontend dibangun tanpa `PUBLIC_MOCK`, seluruh Playwright hijau terhadap backend asli (seed lewat `frontend/e2e/seed.ts` yang memanggil API).

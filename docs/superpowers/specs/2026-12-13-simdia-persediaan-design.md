# Rancangan SIMDIA: Sistem Informasi Persediaan Barang Pakai Habis

Tanggal: 13 Desember 2026. Status: disetujui, dengan tambahan konversi satuan dan rincian biaya perolehan.

Tanda **(usulan)** berarti keputusan yang saya isi sendiri dan boleh dikoreksi.

## 1. Maksud

Satu pemerintah daerah dengan banyak SKPD mencatat persediaan barang pakai habis dan menghasilkan buku serta laporan resmi. Acuan: Permendagri 47/2021 (pembukuan, inventarisasi, pelaporan) dan Permendagri 108/2016 (penggolongan dan kodefikasi). Alasan "agar pengurus barang bisa mencatat dan mencetak laporan resmi" adalah bacaan saya atas permintaan Anda.

## 2. Ruang lingkup

### Masuk tahap pertama

1. Register dengan persetujuan admin, login, logout, lupa password.
2. ACL: peran, hak akses, dan cakupan unit.
3. Audit log.
4. Unit kerja dan kodefikasi barang, keduanya pohon adjacency list.
5. Master barang persediaan (spesifikasi di bawah kode barang).
6. Saldo awal, penerimaan, pengeluaran, beserta nomor dokumen.
7. Stock opname per semester dan tutup periode.
8. Buku dan laporan persediaan.

### Tahap kedua

Nota permintaan, surat permintaan barang, persetujuan, dan SPPB elektronik (Pasal 36 dan 37). Pada tahap pertama nomor SPPB dan berita acara serah terima cukup dicatat.

### Di luar lingkup

Aset tetap, penyusutan, berita acara rekonsiliasi BMD (Pasal 79 dan 80), integrasi SIPD atau SIMDA, aplikasi mobile, multi-pemda.

### Yang membuat aplikasi ini gagal walaupun jalan

- Angka di laporan tidak bisa ditelusuri ke dokumen sumbernya.
- Pengurus barang bisa melihat atau mengubah data unit di luar kewenangannya.
- Transaksi bisa hilang atau berubah tanpa jejak.
- Stok bisa menjadi minus.

## 3. Ketentuan regulasi yang membentuk rancangan

| Pasal (47/2021) | Isi | Akibat pada aplikasi |
|---|---|---|
| 1, 3 | Pengelola Barang, Pengguna Barang, Kuasa Pengguna Barang; Pengurus Barang Pengelola, Pengguna, Pembantu | Menjadi jenis simpul unit kerja dan peran bawaan |
| 33 | Metode perpetual | Stok berubah setiap ada transaksi |
| 34 | Penilaian FIFO, rata-rata, dan/atau harga perolehan terakhir | Dipakai FIFO saja, sehingga nilai keluar berasal dari harga beli |
| 35 | Buku penerimaan, pengeluaran, penyaluran, kartu barang, daftar rusak/usang | Lima keluaran wajib |
| 36, 37 | Alur permintaan dan SPPB | Tahap kedua |
| 38 | Persediaan rusak/usang dikeluarkan dari pencatatan persediaan | Transaksi khusus, masuk daftar rusak/usang |
| 39 | Stock opname tiap semester, berita acara, penyesuaian | Modul opname dan tutup semester |

Format kolom di lampiran 47/2021 berupa gambar hasil pindaian dan **belum saya baca**. Rencana implementasi harus memuat langkah mencocokkan setiap laporan dengan lampiran sebelum laporan dianggap selesai.

## 4. Pendekatan

| Pendekatan | Untung | Rugi |
|---|---|---|
| **A. Svelte SPA + satu Spring Boot bermodul** (dipilih) | Tiga komponen saja, hemat memori, frontend bisa selesai dengan mock | Pemeriksaan hak akses harus diulang penuh di backend |
| B. SvelteKit berserver di depan Spring Boot | Token tidak sampai ke browser | Satu layanan tambahan, logika terbagi |
| C. Microservices | Skala per layanan | Terlalu berat untuk satu pemda di satu VPS |

Anda memilih A dan Docker Compose.

## 5. Teknologi

- **Frontend:** SvelteKit (Svelte 5, TypeScript) dengan adapter statis. Mock memakai MSW, yang mencegat permintaan HTTP asli sehingga kode layar tidak berubah saat pindah ke backend. Uji: Vitest dan Playwright. (usulan)
- **Kontrak API:** berkas OpenAPI ditulis lebih dulu; tipe TypeScript dibangkitkan darinya; backend diuji terhadapnya. (usulan)
- **Backend:** Java 21, Spring Boot 4.x, Spring Security, Spring Data JPA, Flyway. Modul dipisah per paket: `auth`, `acl`, `audit`, `unit`, `barang`, `transaksi`, `opname`, `laporan`. Uji memakai PostgreSQL asli lewat Testcontainers. (usulan)
- **Database:** PostgreSQL.
- **Ekspor:** PDF dan Excel dibuat di backend. Pustaka `ejs-pdf-engine` di folder sebelah mendukung Spring Boot 4 dan dinilai dulu sebelum memilih pustaka lain. (usulan)
- **Prototipe `persediaan`:** logika perhitungan dan contoh data dipakai sebagai acuan; tampilan ditulis ulang di Svelte.

## 6. Pengguna dan hak akses

Hak akses berbentuk `sumberdaya:aksi` (misalnya `transaksi:buat`). Peran adalah kumpulan hak. Pengguna mendapat peran **pada satu unit**, dan berlaku untuk unit itu beserta turunannya.

| Peran bawaan (usulan) | Cakupan | Boleh |
|---|---|---|
| Administrator | seluruh pemda | pengguna, peran, unit, kodefikasi |
| Pengurus Barang Pengelola | seluruh pemda | rekap, tutup/buka periode |
| Pengurus Barang Pengguna | satu SKPD | transaksi, opname, laporan SKPD |
| Pengurus Barang Pembantu | satu unit | transaksi, opname, laporan unit |
| Pimpinan | sesuai unit | baca saja |
| Auditor | seluruh pemda | baca saja, termasuk audit log |

Akun Administrator pertama dibuat saat pemasangan dari variabel lingkungan dan wajib ganti password. Kodefikasi dan unit kerja diubah Administrator; spesifikasi barang boleh ditambah Pengurus Barang. (usulan)

Administrator dapat menambah peran. Pemeriksaan dilakukan di backend pada setiap permintaan; frontend hanya menyembunyikan menu.

## 7. Akun

- **Register:** nama, NIP, email, unit kerja, password. Status `menunggu` sampai disetujui admin yang cakupannya meliputi unit tersebut. Admin menetapkan peran saat menyetujui.
- **Login:** sesi di server (Spring Session JDBC) dengan cookie HttpOnly, Secure, SameSite, ditambah perlindungan CSRF. Sesi bisa dicabut saat akun dinonaktifkan. (usulan)
- **Pengaman:** password di-hash, dibatasi percobaan gagal, pesan galat tidak membocorkan apakah email terdaftar.
- **Lupa password:** tautan lewat email, sekali pakai, berlaku 30 menit; semua sesi lama dicabut. Membutuhkan akun SMTP dari pemda.

## 8. Data

### Pohon (adjacency list)

Setiap baris menyimpan `parent_id`. Turunan diambil dengan `WITH RECURSIVE`. Pemindahan simpul ke bawah turunannya sendiri ditolak. Simpul yang sudah dipakai transaksi tidak dihapus, hanya dinonaktifkan.

- `unit_kerja(id, parent_id, jenis, kode_lokasi, nama, punya_gudang, pejabat, aktif)`. Jenis: pengelola, pengguna, kuasa pengguna, sub-unit. Nama dan NIP pejabat dipakai di tanda tangan laporan. Format `kode_lokasi` mengikuti ketentuan pemda.
- `kode_barang(id, parent_id, level, kode, nama, aktif)`. Tujuh level: akun, kelompok, jenis, objek, rincian objek, sub rincian objek, sub-sub rincian objek. Persediaan berada di bawah 1.1.7.

### Tabel lain

- `barang(id, kode_barang_id, nusp, nama_spesifikasi, satuan_dasar)`. Kartu barang dibuat per nomor urut spesifikasi (Pasal 35 ayat 5).
- `barang_satuan(barang_id, satuan, faktor)`: konversi ke satuan dasar, misalnya 1 box = 12 pcs.
- `biaya_perolehan(transaksi_id, jenis, nilai, keterangan)`: ongkos kirim, admin, pajak, lainnya, dan potongan.
- `pengguna`, `peran`, `hak`, `peran_hak`, `pengguna_peran(pengguna, peran, unit)`, token reset.
- `transaksi` dan `transaksi_item`: satu dokumen bisa memuat banyak barang.
- `lapisan_stok`: satu baris per penerimaan barang per unit, berisi total nilai perolehan, jumlah masuk (satuan dasar), sisa jumlah, sisa nilai, tanggal, dan dokumen sumber.
- `alokasi_keluar`: mencatat pengeluaran mengambil berapa dari lapisan mana, sehingga setiap nilai keluar bisa ditelusuri ke pembeliannya.
- `periode`, `opname`, `opname_item`.
- `audit_log`.

Uang memakai `NUMERIC(18,2)` dan jumlah `NUMERIC(14,2)`; di Java memakai `BigDecimal`.

## 9. Aturan persediaan

- **Jenis masuk:** saldo awal, pembelian, hibah, pengalihan status, penerimaan internal, koreksi tambah.
- **Jenis keluar:** penyaluran, pengeluaran internal, rusak/usang, penghapusan, koreksi kurang.
- **Antar unit:** satu berita acara mencatat pengeluaran internal di unit asal dan penerimaan internal di unit tujuan sekaligus, dengan nilai yang sama; harga beli tiap lapisan ikut pindah. (usulan)
- **Tanpa hapus:** kesalahan dibetulkan dengan pembatalan beralasan. Riwayat tetap ada. (usulan)
- **Tanggal mundur:** boleh selama periode masih terbuka; nilai dihitung ulang, dan ditolak bila stok menjadi minus di tanggal mana pun. (usulan)
- **Bersamaan:** transaksi atas barang dan unit yang sama dikunci supaya dua pengeluaran tidak memakai stok yang sama.
- **Penilaian:** nilai keluar diambil dari harga beli barang yang keluar. Barang yang sama boleh punya banyak harga (beda toko, kurs, atau tanggal). Lapisan terlama habis lebih dulu (FIFO); satu pengeluaran bisa mengambil beberapa lapisan dan dicetak per harga. Rata-rata dan harga perolehan terakhir tidak disediakan.
- **Konversi satuan:** stok selalu disimpan dalam satuan dasar (terkecil). Pembelian dan pengeluaran boleh memakai satuan apa pun yang terdaftar. Faktor konversi disalin ke baris transaksi, sehingga isi box boleh berbeda antar pembelian dan riwayat tidak berubah bila master diubah. (usulan)
- **Nilai perolehan:** harga barang + ongkos kirim + biaya admin + pajak + biaya lain - potongan. Tiap komponen disimpan terpisah. Biaya tingkat dokumen dibagi ke barang sebanding dengan nilai harganya dan bisa diubah manual, dengan jumlah pembagian harus sama dengan totalnya. Memasukkan biaya perolehan ke nilai persediaan sejalan dengan PSAP 05; bagian akuntansi perlu memastikan perlakuan pajaknya. (usulan)
- **Pembulatan:** harga per satuan dasar tidak disimpan sebagai angka bulat rupiah. Nilai keluar = sisa nilai lapisan x jumlah keluar / sisa jumlah, dibulatkan ke sen; pengeluaran yang menghabiskan lapisan mengambil seluruh sisa nilainya, sehingga tidak ada selisih. (usulan)
- **Keseimbangan:** untuk setiap barang dan unit, nilai saldo awal + seluruh masuk = seluruh keluar + saldo akhir, tanpa selisih rupiah. Ini diuji otomatis dan ditampilkan di laporan persediaan.
- **Stock opname:** jumlah fisik dibandingkan dengan buku; selisih menjadi koreksi setelah berita acara disahkan. Koreksi tambah atas barang yang pernah disalurkan memakai harga beli asalnya; kelebihan yang asalnya tidak diketahui memakai harga beli terakhir dan tampil sebagai baris koreksi tersendiri. (usulan)
- **Penyaluran:** tujuan berupa unit atau nama penerima. Barang yang sudah disalurkan keluar dari stok; sisa yang belum dipakai di unit pemakai saat opname (Pasal 39 ayat 2) dicatat kembali sebagai koreksi tambah. (usulan)
- **Pembatalan:** ditolak bila membuat stok minus atau bila periodenya sudah ditutup.
- **Tutup periode:** dilakukan per unit per semester oleh Pengurus Barang Pengelola setelah berita acara opname disahkan. Semester yang ditutup tidak bisa diubah. Saldo akhir tahun menjadi saldo awal tahun berikutnya, lapisan harga FIFO ikut terbawa. (usulan)

## 10. Audit log

Mencatat login berhasil dan gagal, perubahan akun dan hak akses, semua perubahan master dan transaksi, tutup/buka periode, dan ekspor laporan. Isi: waktu, pelaku, aksi, objek, nilai sebelum dan sesudah (JSONB), alamat IP. Hanya bisa ditambah: akun database aplikasi tidak diberi hak ubah dan hapus atas tabel ini. Password dan token tidak pernah dicatat.

## 11. Keluaran

Buku penerimaan, buku pengeluaran, buku penyaluran, kartu barang, daftar rusak/usang, berita acara stock opname, dan laporan persediaan semester serta tahunan. Disaring per unit dan periode; bisa direkap ke SKPD dan pemda. Semuanya bisa dicetak, diekspor ke PDF dan Excel.

## 12. Urutan pengerjaan

### Fase 1: Frontend dengan data tiruan

1. Kerangka proyek, tata letak, navigasi, komponen dasar.
2. Kontrak OpenAPI dan MSW dengan data contoh.
3. Register, login, lupa password.
4. Pengguna, peran, ACL, audit log.
5. Pohon unit kerja dan kodefikasi, master barang.
6. Saldo awal, penerimaan, pengeluaran.
7. Stock opname, tutup periode, laporan.

**Selesai bila:** semua alur bisa diklik dan diuji dengan mock, lalu diperiksa bersama calon pengguna.

### Fase 2: Backend

Urutannya: kerangka dan keamanan, auth, ACL, audit, unit, kodefikasi dan barang, transaksi dan mesin penilaian, opname dan periode, laporan. Setiap modul disambungkan ke frontend begitu selesai, dan mock-nya dimatikan.

Skema tabel dan migrasi Flyway tiap modul ditulis bersama modulnya, supaya tidak perlu membuat penyimpanan sementara yang lalu dibuang. (usulan)

**Selesai bila:** seluruh frontend berjalan tanpa mock dan uji hak akses lintas unit lulus.

### Fase 3: Pematangan database

Meninjau indeks dan constraint, hak akses akun database, impor kode barang resmi, impor unit kerja dan saldo awal dari Excel, uji beban dengan data setahun, serta uji pencadangan dan pemulihan.

**Selesai bila:** data asli termuat dan pemulihan dari cadangan sudah dicoba.

### Fase 4: Deployment

Lihat bagian 13.

## 13. Deployment ke satu VPS

### Docker Compose, bukan Kubernetes

- Dengan satu server, Kubernetes tidak memberi ketahanan bila server itu mati.
- Komponen kendalinya memakan memori yang lebih berguna untuk Java dan PostgreSQL.
- Sertifikat, penyimpanan, jaringan, dan pembaruan klaster menambah beban rawat.
- Compose cukup untuk tiga kontainer, dan image yang sama tetap bisa dipakai bila kelak pindah ke Kubernetes.

Kubernetes layak ditinjau bila sudah ada tiga server atau lebih, atau pemda mensyaratkan layanan tanpa jeda.

### Isi

```
Internet → 443 → nginx (berkas Svelte + TLS) → backend:8080 → postgres:5432
                                                (hanya jaringan internal Docker)
```

- Spesifikasi: minimum 2 vCPU, 4 GB RAM, 60 GB SSD; disarankan 4 vCPU dan 8 GB. Ini perkiraan saya, diukur ulang saat uji beban. (usulan)
- Ubuntu LTS, firewall hanya membuka 22, 80, 443; SSH dengan kunci.
- HTTPS dari Let's Encrypt; rahasia di berkas `.env` yang tidak masuk git.
- Volume untuk data PostgreSQL, healthcheck, restart otomatis, rotasi log.
- Cadangan `pg_dump` harian, **disalin ke luar VPS**, disimpan 30 hari, pemulihan diuji berkala.
- Rilis: bangun image bertag versi, cadangkan, `docker compose up -d`. Ada jeda singkat saat restart. Rollback ke tag sebelumnya; migrasi database dibuat kompatibel mundur.
- Lingkungan uji (staging) terpisah dari produksi.

## 14. Asumsi dan yang dibutuhkan dari Anda

- Skala sampai sekitar 100 SKPD dan 500 pengguna. (usulan)
- Antarmuka berbahasa Indonesia, dipakai terutama di komputer, tetap bisa dibuka di ponsel. (usulan)
- Daftar kode barang resmi dalam bentuk Excel atau CSV, termasuk pemutakhiran setelah 2016 (belum saya periksa) dan tambahan dari keputusan kepala daerah.
- Struktur unit kerja dan kode lokasi pemda.
- Contoh laporan yang sekarang diterima BPKAD atau pemeriksa.
- Akun SMTP, domain, dan VPS.

## 15. Diserahkan kepada pelaksana

Desain visual, pemilihan pustaka pendukung, bentuk rinci endpoint, pembagian paket di dalam modul, dan cara menyimpan hasil perhitungan stok (dihitung saat dibaca atau disimpan), selama aturan di bagian 9 terpenuhi.

# Identitas aplikasi, format laporan 47/2021, dan tutup buku

## Maksud
Pemda bisa memasang identitasnya sendiri, mencetak laporan yang bentuknya mengikuti lampiran
Permendagri 47/2021, dan mengunci satu tahun buku lewat persetujuan berjenjang sehingga saldo
akhirnya menjadi saldo awal tahun berikutnya.

## Keputusan pemilik produk
- Persetujuan tutup buku **3 tahap**: Pengurus Barang unit mengajukan, Pengguna Barang (akun
  Pimpinan) menyetujui, Pengurus Barang Pengelola mengesahkan.
- Data yang belum ada **ditambahkan sebagai isian** (nama dokumen, SPPB, pangkat/golongan,
  petugas kedua berita acara).
- Rusak/usang dibuat **dua bentuk**: Laporan semester IV.I.2 dan Daftar BMD II.O.

## Pendekatan persetujuan yang dipertimbangkan
1. 3 tahap tetap (dipilih): cukup untuk jenjang pengguna ke pengelola, sedikit kode.
2. 4 tahap dengan verifikasi UPT: lebih ketat, menambah satu akun wajib per UPT.
3. Tahapan diatur admin: paling luwes, paling besar, dan belum ada kebutuhan.

## Identitas
- `GET /api/identitas` terbuka (dipakai halaman masuk); `PUT` memerlukan `pengaturan:kelola`
  (Administrator, hanya di unit puncak).
- Isian: nama aplikasi, penjelasan, provinsi, kabupaten/kota, tempat tanda tangan, logo situs,
  logo laporan, gambar latar halaman masuk. Gambar berupa data URL PNG/JPEG/WebP, diperkecil di
  peramban. SVG ditolak.
- Bawaan tanpa unggahan: ikon kotak yang sudah dipakai, latar warna polos. Tidak ada gambar stok.
- Halaman publik: panel identitas 2/3 kiri, formulir 1/3 kanan; di bawah 900px bertumpuk.
- Logo laporan tampil di layar, cetak, dan PDF. Excel tidak memuat logo.

## Laporan
Sumber kolom: `docs/lampiran-47-2021-laporan.md`.
- Judul kolom bertingkat, baris nomor kolom, dan tanda tangan sesuai tiap format; buku mutasi dan
  kartu barang tanpa tanda tangan.
- `Nama Barang` diambil dari nama kodefikasi; nama barang di aplikasi menjadi `Spesifikasi Nama
  Barang`; NUSP = `kode.nusp`. Karena itu tidak perlu isian spesifikasi baru.
- Kode barang ditulis utuh dalam satu kolom, tidak dipecah per digit level.
- Harga satuan FIFO: satu baris per harga satuan pada posisi saldo.
- Laporan Persediaan menjadi IV.I.10 (posisi akhir); mutasi tambah/kurang per objek (kode level 4)
  menjadi laporan tersendiri IV.L.1.1.
- Berita acara opname: satu dokumen per opname (yang SAH terakhir dalam periode, unit itu saja),
  dengan narasi, tabel, tiga tanda tangan, dan lampiran per kode barang.
- Isian baru: transaksi `namaDokumen`, `sppbNomor`, `sppbTanggal`, `statusPenggunaan`;
  pejabat `pangkat`; opname `petugas` (nama, NIP, pangkat, jabatan) dan `tempat`.

## Tutup buku
- Per unit per tahun. Syarat pengajuan: kedua semester tahun itu tertutup, dan bila unit punya
  dokumen sebelum tahun itu maka tahun sebelumnya sudah disahkan.
- Status: MENUNGGU_PENGGUNA, MENUNGGU_PENGELOLA, DISAHKAN, DITOLAK. Tolak wajib beralasan.
  Yang ditolak boleh diajukan lagi.
- Selama menunggu atau sesudah disahkan, semester tahun itu tidak bisa dibuka kembali.
- Pengaju tidak boleh menyetujui atau mengesahkan pengajuannya sendiri.
- Saat diajukan, saldo akhir per barang dan lapisan harga disimpan sebagai potret. Sesudah
  disahkan potret itu adalah saldo awal tahun berikutnya. Tidak dibuat dokumen SALDO_AWAL baru,
  karena mesin stok sudah membawa lapisan lintas tahun; dokumen baru akan menggandakan stok.

## Bukan tujuan
Tahapan persetujuan yang bisa diatur, tanda tangan elektronik, ekspor dari server, kolom level
kode terpisah, dan pencocokan dengan salinan resmi JDIH pusat.

## Urutan pengerjaan
Identitas dan halaman masuk, isian baru, laporan, tutup buku, verifikasi, push.

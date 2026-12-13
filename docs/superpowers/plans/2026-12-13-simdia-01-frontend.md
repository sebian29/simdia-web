# SIMDIA Fase 1: Frontend dengan Data Tiruan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Semua alur bisa diklik dan diuji tanpa backend.

**Architecture:** SvelteKit SPA; layar memanggil `/api/*` lewat klien bertipe dari OpenAPI; MSW menjawab di browser dan di Vitest.

**Tech Stack:** Svelte 5, SvelteKit, TypeScript, adapter-static, openapi-typescript, openapi-fetch, MSW, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-13-simdia-persediaan-design.md`. Baca juga berkas induk `2026-12-13-simdia-00-induk.md` (batasan, kode peran, mesin penilaian).

Prototipe `../persediaan/src` boleh dibaca sebagai acuan bentuk laporan dan data contoh. Metode rata-rata dan harga terakhir di sana **tidak** dipakai.

Perintah dijalankan dari `frontend/`.

---

### Task 1: Kerangka proyek dan tata letak

**Files:**
- Create: `.gitignore` (akar repo), `frontend/` (scaffold), `frontend/src/routes/+layout.ts`, `frontend/src/routes/(app)/+layout.svelte`, `frontend/src/lib/menu.ts`
- Test: `frontend/src/lib/menu.test.ts`

**Interfaces:**
- Produces: `menuUntuk(hak: string[]): MenuItem[]`, `type MenuItem = { href: string; label: string; hak: string }`

- [ ] **Step 1:** Di akar repo jalankan `git init`, lalu `npx sv create frontend --template minimal --types ts --no-add-ons`. Pasang `@sveltejs/adapter-static`, `vitest`, `@playwright/test`. Set adapter-static dengan `fallback: 'index.html'`, dan `ssr = false` di `+layout.ts`.
- [ ] **Step 2:** Tulis uji

```ts
test('menu hanya berisi yang diizinkan', () => {
  expect(menuUntuk(['transaksi:baca']).map((m) => m.href)).toEqual(['/transaksi']);
  expect(menuUntuk([])).toEqual([]);
});
```

- [ ] **Step 3:** `npx vitest run` → FAIL (`menuUntuk` belum ada).
- [ ] **Step 4:** Implementasi `menuUntuk` dengan menu: `/transaksi` (`transaksi:baca`), `/opname` (`opname:baca`), `/laporan` (`laporan:baca`), `/barang` (`barang:baca`), `/kodefikasi` (`kodefikasi:baca`), `/unit` (`unit:baca`), `/pengguna` (`pengguna:baca`), `/peran` (`peran:kelola`), `/audit` (`audit:baca`), `/periode` (`periode:kelola`). Tata letak: navigasi samping, tombol menu di layar sempit, tautan "Lewati ke isi".
- [ ] **Step 5:** `npx vitest run` → PASS; `npm run build` sukses.
- [ ] **Step 6:** `git add -A && git commit -m "feat(fe): kerangka SvelteKit dan menu"`

### Task 2: Kontrak OpenAPI dan MSW

**Files:**
- Create: `api/openapi.yaml`, `api/fixtures/penilaian.json`, `api/fixtures/biaya.json`, `frontend/src/lib/api/client.ts`, `frontend/src/lib/api/schema.d.ts` (dibangkitkan), `frontend/src/mocks/{browser.ts,server.ts,db.ts,handlers/index.ts}`, `frontend/src/hooks.client.ts`
- Test: `frontend/src/lib/api/client.test.ts`

**Interfaces:**
- Produces: `api` (instans `openapi-fetch<paths>`, `credentials: 'include'`, mengirim header `X-XSRF-TOKEN` dari cookie `XSRF-TOKEN`); `class GalatApi extends Error { status: number; kode: string; errors: Record<string,string> }`; `ambil<T>(p): Promise<T>` yang melempar `GalatApi`; `db` mock dengan `reset()`.

**Endpoint yang harus ada di kontrak** (semua di bawah `/api`; daftar memakai `?halaman&ukuran&cari`, balasan `{data, total}`):

| Sumber | Operasi |
|---|---|
| auth | `GET csrf`, `POST register`, `POST login`, `POST logout`, `GET saya`, `POST lupa-password`, `POST reset-password` |
| publik | `GET /api/publik/unit` → `[{id,nama}]`, tanpa login, untuk formulir daftar |
| pengguna | `GET`, `POST {id}/setujui` `{peran,unitId}`, `POST {id}/tolak`, `POST {id}/nonaktifkan`, `PUT {id}/peran` |
| peran | `GET`, `POST`, `PUT {id}`, `GET /api/hak` |
| unit | `GET` (semua, datar, dengan `parentId`), `POST`, `PATCH {id}` |
| kode-barang | `GET ?parentId`, `POST`, `PATCH {id}`, `POST impor` |
| barang | `GET`, `POST`, `PATCH {id}` |
| transaksi | `GET`, `GET {id}`, `POST` (header `Idempotency-Key`), `POST {id}/batalkan` `{alasan}` |
| stok | `GET ?unitId&barangId&tanggal` |
| opname | `GET`, `POST`, `GET {id}`, `PUT {id}/item`, `POST {id}/sahkan` |
| periode | `GET`, `POST tutup`, `POST buka` `{alasan}` |
| laporan | `GET {jenis}?unitId&barangId&dari&sampai&format=json\|pdf\|xlsx` |
| audit | `GET ?dari&sampai&pelaku&aksi` |

Skema inti:

```
Saya        { id, nama, email, peran: [{kode, unitId, unitNama}], hak: string[] }
Unit        { id, parentId|null, jenis: PENGELOLA|PENGGUNA|KUASA_PENGGUNA|SUB_UNIT,
              kodeLokasi, nama, punyaGudang, pejabat: [{jabatan,nama,nip}], aktif }
KodeBarang  { id, parentId|null, level: 1..7, kode, nama, aktif, punyaAnak }
Barang      { id, kodeBarangId, kode, nusp, nama, satuanDasar, satuan: [{satuan, faktor}] }
TransaksiInput { jenis, tanggal, unitId, unitTujuanId?, penerima?, nomorDokumen,
              sumber?, keterangan?,
              item: [{barangId, satuan, qty, hargaSatuan?, biayaDibagi?, asalItemId?}],
              biaya: [{jenis, nilai, keterangan?}] }
Transaksi   TransaksiInput + { id, status: AKTIF|BATAL, total,
              item[]: {id, faktor, qtyDasar, nilaiHarga, biayaDibagi, nilai,
                       alokasi: [{lapisanDokumen, tanggalBeli, qtyDasar, nilai}]} }
```

`hargaSatuan` adalah harga per satuan yang dipilih (per box bila satuan = box). `biayaDibagi` diisi hanya untuk pembagian manual.

- [ ] **Step 1:** Tulis `openapi.yaml` sesuai tabel dan skema, lalu `npx openapi-typescript ../api/openapi.yaml -o src/lib/api/schema.d.ts`. Tulis kedua berkas fixtures sesuai berkas induk.
- [ ] **Step 2:** Tulis uji

```ts
test('galat problem+json menjadi GalatApi', async () => {
  server.use(http.get('*/api/auth/saya', () =>
    HttpResponse.json({ status: 401, kode: 'BELUM_MASUK', detail: 'Silakan masuk' },
      { status: 401, headers: { 'Content-Type': 'application/problem+json' } })));
  await expect(ambil(api.GET('/api/auth/saya'))).rejects.toMatchObject({ status: 401, kode: 'BELUM_MASUK' });
});
```

- [ ] **Step 3:** `npx vitest run src/lib/api` → FAIL.
- [ ] **Step 4:** Implementasi klien. `db.ts` menyimpan di `localStorage` (di Vitest di memori) dengan data contoh: pemda, 2 SKPD masing-masing 1 kuasa pengguna, satu akun per peran (password `Contoh-sandi-123`), pohon kode sampai `1.1.7.01`, 3 barang (HVS dengan `rim` dan `box = 5 rim`). MSW hanya dimuat bila `PUBLIC_MOCK=1`.
- [ ] **Step 5:** Uji PASS. `npm run build` tanpa `PUBLIC_MOCK`, lalu pastikan `build/` tidak memuat string `Contoh-sandi-123`.
- [ ] **Step 6:** Commit `feat(fe): kontrak API dan mock MSW`

### Task 3: Register, login, lupa password

**Files:**
- Create: `frontend/src/routes/(publik)/{masuk,daftar,lupa-password,reset-password}/+page.svelte`, `frontend/src/lib/auth.svelte.ts`, `frontend/src/lib/validasi.ts`, `frontend/src/mocks/handlers/auth.ts`
- Test: `frontend/src/lib/validasi.test.ts`, `frontend/e2e/auth.spec.ts`, `frontend/playwright.config.ts`

**Interfaces:**
- Produces: `sesi.saya: Saya | null`, `sesi.muat()`, `sesi.punya(hak: string): boolean`; `cekPassword(p: string): string | null`; `cekNip(n: string): string | null`

- [ ] **Step 1:** Uji

```ts
test('aturan password dan NIP', () => {
  expect(cekPassword('abc')).toBe('Minimal 12 karakter');
  expect(cekPassword('sandi-panjang-123')).toBeNull();
  expect(cekNip('123')).toBe('NIP harus 18 digit');
  expect(cekNip('199001012015011001')).toBeNull();
});
```

```ts
test('akun baru menunggu persetujuan', async ({ page }) => {
  // daftar akun baru, lalu coba masuk
  await expect(page.getByRole('alert')).toContainText('menunggu persetujuan');
});
test('lupa password tidak membocorkan email', async ({ page }) => {
  // kirim email yang tidak terdaftar
  await expect(page.getByRole('status')).toContainText('Jika email terdaftar');
});
```

- [ ] **Step 2:** `npx playwright test auth` → FAIL.
- [ ] **Step 3:** Implementasi halaman, penjaga rute di `(app)/+layout.svelte` (401 → `/masuk?lanjut=`), dan handler mock. Login salah: "Email atau password salah".
- [ ] **Step 4:** `npx vitest run && npx playwright test auth` → PASS.
- [ ] **Step 5:** Commit `feat(fe): autentikasi`

### Task 4: Pengguna, peran, audit log

**Files:**
- Create: `frontend/src/routes/(app)/{pengguna,peran,audit}/+page.svelte`, `frontend/src/lib/komponen/{Tabel,Dialog,Formulir}.svelte`, handler mock `pengguna.ts`, `audit.ts`
- Test: `frontend/e2e/acl.spec.ts`

**Interfaces:**
- Produces: `<Tabel kolom data total halaman onhalaman>`, `<Dialog judul terbuka ontutup>`; dipakai semua tugas berikutnya.

- [ ] **Step 1:** Uji: (a) Administrator menyetujui akun `menunggu` dengan peran `PENGURUS_PEMBANTU` pada satu unit, akun itu lalu bisa masuk; (b) pengguna pembantu membuka `/pengguna` langsung melihat "Anda tidak berhak membuka halaman ini"; (c) halaman audit menampilkan baris `PENGGUNA_DISETUJUI` setelah (a).
- [ ] **Step 2:** `npx playwright test acl` → FAIL.
- [ ] **Step 3:** Implementasi tiga halaman dan handler. Mock menulis audit untuk setiap perubahan.
- [ ] **Step 4:** PASS. Commit `feat(fe): pengguna, peran, audit`

### Task 5: Unit kerja, kodefikasi, barang

**Files:**
- Create: `frontend/src/lib/pohon.ts`, `frontend/src/lib/komponen/Pohon.svelte`, `frontend/src/routes/(app)/{unit,kodefikasi,barang}/+page.svelte`, handler mock `unit.ts`, `barang.ts`
- Test: `frontend/src/lib/pohon.test.ts`, `frontend/e2e/master.spec.ts`

**Interfaces:**
- Produces: `susunPohon<T extends {id:string; parentId:string|null}>(datar: T[]): Simpul<T>[]`, `turunan(datar, id): Set<string>` (termasuk `id`), `<Pohon simpul onpilih muatAnak?>`

- [ ] **Step 1:** Uji

```ts
const d = [{id:'a',parentId:null},{id:'b',parentId:'a'},{id:'c',parentId:'b'}];
expect(susunPohon(d)[0].anak[0].anak[0].id).toBe('c');
expect([...turunan(d,'b')].sort()).toEqual(['b','c']);
```

E2E: memindahkan unit ke bawah turunannya sendiri menampilkan "Induk tidak boleh berasal dari turunannya"; menambah barang dengan satuan `box` faktor `12` tersimpan dan tampil "1 box = 12 pcs"; faktor `0` ditolak.

- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Implementasi. Kodefikasi memuat anak per simpul (`?parentId`). Pohon dapat dioperasikan dengan keyboard (pola ARIA tree). Barang dipilih di bawah simpul level 7 berawalan `1.1.7`.
- [ ] **Step 4:** PASS. Commit `feat(fe): pohon unit, kodefikasi, master barang`

### Task 6: Mesin penilaian dan form transaksi

**Files:**
- Create: `frontend/src/mocks/penilaian.ts`, `frontend/src/lib/angka.ts`, `frontend/src/routes/(app)/transaksi/{+page.svelte,baru/+page.svelte,[id]/+page.svelte}`, `frontend/src/lib/komponen/{BarisBarang,BiayaPerolehan}.svelte`, handler mock `transaksi.ts`
- Test: `frontend/src/mocks/penilaian.test.ts`, `frontend/src/lib/angka.test.ts`, `frontend/e2e/transaksi.spec.ts`

**Interfaces:**
- Produces: `nilaiBarang(kejadian: Kejadian[]): HasilNilai` (tipe di berkas induk, uang dalam sen, jumlah dalam seperseratus); `bagiBiaya(nilaiBaris: number[], biaya: number): number[]`; `keSen(s: string): number`; `dariSen(n: number): string`; `rupiah(s: string): string`; `uraiSatuan(qtyDasar: string, satuan: {satuan:string;faktor:string}[], dasar: string): string` (contoh `"1 box 3 pcs"`)

- [ ] **Step 1:** Tulis uji yang memutar semua kasus `api/fixtures/penilaian.json` dan `biaya.json` terhadap `nilaiBarang` dan `bagiBiaya`, ditambah:

```ts
expect(uraiSatuan('15.00', [{satuan:'box',faktor:'12'}], 'pcs')).toBe('1 box 3 pcs');
```

- [ ] **Step 2:** `npx vitest run penilaian angka` → FAIL.
- [ ] **Step 3:** Implementasi sesuai aturan 1 sampai 4 di berkas induk.
- [ ] **Step 4:** PASS. Commit `feat(fe): mesin penilaian FIFO`
- [ ] **Step 5:** Tulis E2E:
  - beli 1 box (12 pcs) harga 90000, ongkir 7000, admin 1000, pajak 2000 → total `Rp100.000,00`, tampil "≈ Rp8.333,33 per pcs"; keluarkan 1 pcs → nilai `Rp8.333,33`;
  - keluar melebihi stok → pesan `STOK_KURANG` menyebut jumlah tersedia;
  - batalkan pembelian yang sudah dipakai → ditolak, pesan menyebut nomor dokumen pengeluaran;
  - detail pengeluaran menampilkan alokasi per dokumen pembelian.
- [ ] **Step 6:** `npx playwright test transaksi` → FAIL.
- [ ] **Step 7:** Implementasi satu form yang isiannya mengikuti jenis: masuk menampilkan harga dan biaya; keluar menampilkan penerima atau unit tujuan; `TRANSFER` mewajibkan unit tujuan; `KOREKSI_TAMBAH` boleh memilih baris penyaluran asal (`asalItemId`) agar memakai harga belinya. Tombol simpan nonaktif selama mengirim; `Idempotency-Key` dibuat sekali per isian form. Pembagian biaya otomatis, bisa diubah manual dengan sisa yang belum dibagi ditampilkan.
- [ ] **Step 8:** PASS. Commit `feat(fe): transaksi persediaan`

### Task 7: Stock opname, periode, laporan

**Files:**
- Create: `frontend/src/routes/(app)/{opname,opname/[id],periode,laporan/[jenis]}/+page.svelte`, `frontend/src/lib/komponen/KepalaLaporan.svelte`, `frontend/src/app.css` (aturan cetak), handler mock `opname.ts`, `laporan.ts`
- Test: `frontend/e2e/opname-laporan.spec.ts`

- [ ] **Step 1:** E2E: (a) opname dengan fisik kurang 2 dari buku, disahkan, muncul transaksi `KOREKSI_KURANG` 2; (b) tutup semester tanpa opname sah ditolak; (c) setelah ditutup, transaksi bertanggal dalam semester itu ditolak `PERIODE_TERTUTUP`; (d) laporan persediaan menampilkan baris total dengan saldo awal + masuk = keluar + saldo akhir; (e) kartu barang menampilkan harga beli per lapisan.
- [ ] **Step 2:** `npx playwright test opname-laporan` → FAIL.
- [ ] **Step 3:** Implementasi. Laporan: filter unit dan periode, kepala dan blok tanda tangan dari `pejabat` unit, cetak A4 landscape tanpa navigasi. Tombol PDF/Excel menampilkan "Tersedia setelah backend tersambung" di mode mock.
- [ ] **Step 4:** PASS, lalu `npx vitest run && npx playwright test` seluruhnya hijau.
- [ ] **Step 5:** Commit `feat(fe): opname, periode, laporan`

### Gerbang fase 1

- [ ] Ambil contoh format lampiran Permendagri 47/2021 (halaman hasil pindaian, mulai halaman 45 PDF) dan contoh laporan yang diterima BPKAD; samakan kolom setiap laporan.
- [ ] Peragakan ke pengurus barang dan BPKAD; catat perubahan dan selesaikan sebelum fase 2.

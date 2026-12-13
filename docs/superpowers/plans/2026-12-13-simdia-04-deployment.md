# SIMDIA Fase 4: Deployment ke Satu VPS

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi jalan di satu VPS dengan HTTPS, cadangan harian, dan cara rilis serta rollback yang teruji.

**Architecture:** Docker Compose berisi `web` (Nginx + berkas Svelte), `backend`, `postgres`. Hanya `web` yang membuka port.

**Spec:** `docs/superpowers/specs/2026-12-13-simdia-persediaan-design.md`, bagian 13. Baca juga berkas induk.

## Rekomendasi: Docker Compose, bukan Kubernetes

| Hal | Docker Compose | Kubernetes (k3s) di satu VPS |
|---|---|---|
| Server mati | layanan mati | layanan tetap mati |
| Memori tambahan | hampir nol | ratusan MB sampai lebih dari 1 GB |
| Yang dirawat | satu berkas YAML | manifest, ingress, volume, sertifikat, upgrade klaster |
| Rilis tanpa jeda | tidak (jeda singkat) | bisa |

Keunggulan utama Kubernetes, yaitu bertahan saat satu server rusak, tidak ada pada satu VPS. Tinjau lagi bila sudah ada tiga server atau lebih, atau pemda mewajibkan layanan tanpa jeda. Image yang dibuat di sini tetap bisa dipakai.

VPS: minimum 2 vCPU / 4 GB / 60 GB SSD, disarankan 4 vCPU / 8 GB (perkiraan, cocokkan dengan hasil uji beban).

---

### Task 1: Image dan Compose

**Files:**
- Create: `deploy/Dockerfile.backend`, `deploy/Dockerfile.web`, `deploy/nginx.conf`, `deploy/compose.yaml`, `deploy/.env.contoh`, `.dockerignore`
- Test: `deploy/skrip/asap.sh`

- [ ] **Step 1:** `asap.sh <url>` memeriksa: `/` 200; `/transaksi` 200 (fallback SPA); `/api/auth/saya` 401; `/actuator/health` 404 dari luar; header `Strict-Transport-Security`, `X-Content-Type-Options`, `Content-Security-Policy` ada.
- [ ] **Step 2:** `Dockerfile.backend` dua tahap (JDK 21 membangun, JRE 21 menjalankan sebagai pengguna non-root, `-XX:MaxRAMPercentage=70`). `Dockerfile.web`: Node membangun tanpa `PUBLIC_MOCK`, Nginx menyajikan.
- [ ] **Step 3:** `compose.yaml`: `postgres:18` dengan volume di `/var/lib/postgresql` dan `init-role.sh`; healthcheck pada ketiga layanan; `restart: unless-stopped`; batas memori; log `max-size: 10m, max-file: 5`; `backend` dan `postgres` tanpa `ports`.
- [ ] **Step 4:** `nginx.conf`: proxy `/api` dengan `X-Forwarded-For` dan `X-Forwarded-Proto`; `limit_req` pada `/api/auth/`; `client_max_body_size 10m`; cache panjang untuk aset berhash, `no-cache` untuk `index.html`. Backend: `server.forward-headers-strategy=native`, percayai hanya jaringan Compose.
- [ ] **Step 5:** `.env.contoh` berisi nama variabel tanpa nilai rahasia: password kedua peran database, admin awal, SMTP, domain, tujuan `rclone`, tag image.
- [ ] **Step 6:** Jalankan lokal dengan sertifikat uji: `docker compose up -d --build` lalu `asap.sh https://localhost` → semua lulus; IP asli tampil di audit log.
- [ ] **Step 7:** Commit `feat(ops): image dan compose`

### Task 2: Menyiapkan VPS

**Files:**
- Create: `docs/pemasangan.md`

- [ ] **Step 1:** Tulis dan jalankan: Ubuntu LTS terbaru; pengguna `deploy` non-root; SSH hanya kunci, login root mati; `ufw` hanya 22, 80, 443; `unattended-upgrades`; zona waktu server; swap 2 GB; Docker Engine dan plugin Compose dari repo resmi. Catatan: port yang dipublikasikan Docker melewati `ufw`, jadi jangan publikasikan port lain.
- [ ] **Step 2:** Arahkan DNS, terbitkan sertifikat pertama dengan `certbot certonly --standalone` sebelum `web` dijalankan, lalu perpanjangan otomatis metode `webroot` dengan `nginx -s reload`. `certbot renew --dry-run` harus lulus.
- [ ] **Step 3:** `.env` di server berizin `600`.
- [ ] **Step 4:** Periksa dari luar: hanya 22, 80, 443 terbuka. Commit `docs(ops): pemasangan VPS`

### Task 3: Rilis, rollback, dan staging

**Files:**
- Create: `deploy/skrip/{rilis.sh,rollback.sh}`, `deploy/compose.staging.yaml`, `.github/workflows/ci.yml` (atau setara di layanan git yang dipakai)

- [ ] **Step 1:** CI: `./mvnw verify`, `vitest`, Playwright, lalu bangun image bertag nomor versi.
- [ ] **Step 2:** `rilis.sh <versi>`: cadangkan → ambil image → `docker compose up -d` → `asap.sh`; bila gagal jalankan `rollback.sh`. Migrasi hanya boleh menambah; penghapusan kolom menunggu satu rilis.
- [ ] **Step 3:** Staging memakai nama proyek, volume, subdomain, dan data sendiri, di balik basic auth.
- [ ] **Step 4:** Latihan di staging: rilis versi rusak, pastikan rollback otomatis terjadi. Commit `feat(ops): rilis dan rollback`

### Task 4: Operasional dan go-live

**Files:**
- Create: `docs/operasional.md`, `deploy/skrip/pantau.sh`

- [ ] **Step 1:** `cron`: `cadangkan.sh` harian pukul 01.00; `uji-pemulihan.sh` mingguan; `pantau.sh` tiap 5 menit (kontainer tidak sehat, disk > 80%, cadangan terakhir > 26 jam, sertifikat < 14 hari) mengirim email.
- [ ] **Step 2:** Pantau ketersediaan dari luar server.
- [ ] **Step 3:** `operasional.md`: cara rilis, rollback, pemulihan, reset admin, membuka periode.
- [ ] **Step 4:** Go-live: muat data resmi, opname awal disahkan BPKAD, latih pengurus barang, dua minggu pencatatan paralel dengan cara lama dan cocokkan totalnya.

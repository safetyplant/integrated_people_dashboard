# Integrated People Dashboard – KPP Mining

Aplikasi web. **Halaman dashboard dapat dilihat tanpa login**; **Data & Excel memerlukan login** (kelola data, input kesehatan, unggah & unduh .xlsx ada di halaman ini):
- **Kesehatan karyawan**: sakit kritis & kronis, temuan MCU + tindak lanjut, pelaksanaan MCU
- **Roster operator forklift & merlo** (shift S1/S2, off, cuti, penanda induksi)
- **Pengajuan SIMPER** (status, rekap per unit)

Arsitektur: `public/` (front-end statis) → `app.js` (REST API Express) → **Neon Postgres** (lewat HTTP driver). Dihosting di **Wasmer Edge**, kode di **GitHub**.

```
├── server.js              # titik masuk (npm start)
├── app.js                 # API + login + statis
├── db.js                  # koneksi Neon
├── schema.sql             # tabel database
├── scripts/               # init-db.js, add-user.js, seed-lib.js
├── data/                  # seed.json (DATA ASLI, di-gitignore), seed.sample.json, demo-health.json (fiktif)
├── public/                # index.html, logo.png, vendor/chart.umd.js
├── test/api.test.js       # uji API (PGlite = Postgres in-memory)
└── .github/workflows/ci.yml
```

## Scan MCU (Data & Excel > Scan MCU, khusus admin)
Unggah PDF/foto hasil MCU -> data dibaca di browser (teks PDF; halaman berupa gambar dibaca OCR, maksimal 8 halaman) -> periksa di pratinjau -> Simpan. Terisi: karyawan, pelaksanaan MCU, temuan, dan Dashboard. Aturan pembacaan mengikuti format laporan Klinik Ultra Medica; format klinik lain perlu dicek lebih teliti. Pustaka (pdf.js, Tesseract) ada di `public/vendor/`. CSP memerlukan `wasm-unsafe-eval` untuk OCR.

File asli roster "ROSTER OPERATOR FORKLIFT & MERLO" bisa diunggah lewat Data & Excel.

## Pengingat MCU tahunan
MCU dianggap berlaku 1 tahun. Karyawan yang jatuh temponya dalam 30 hari (bisa diubah ke 60/90 di halaman) atau sudah lewat diberi keterangan "Segera MCU" dan otomatis masuk Daftar Pengajuan MCU. Daftar ini dihitung dari data MCU, tidak disimpan terpisah.

## Unduh PDF
Di menu Data & Excel (perlu login): Pengajuan SIMPER (A4 tegak, semua data) dan Roster (A4 mendatar, bulan yang dipilih), masing-masing satu lembar.

## Akses & login
| Siapa | Bisa |
|---|---|
| Tanpa login | Melihat Dashboard, Pelaksanaan MCU, Temuan MCU, Sakit Kronis & Kritis, Roster, Pengajuan SIMPER |
| `viewer` (login) | Sama + Data & Excel |
| `admin` (login) | Semua, termasuk input, kelola, dan impor Excel (mengubah data) |

Akun admin utama = **`ADMIN_USERNAME` / `ADMIN_PASSWORD`** di Environment Variables Wasmer (dibaca langsung oleh server, tidak perlu ada di tabel `users`).
Akun tambahan: `npm run user:add -- nama passwordkuat123 viewer` (disimpan di tabel `users`).
Setelah mengubah Environment Variables, deploy ulang.

## 1. Siapkan Neon
1. Buat project di https://console.neon.tech → salin **connection string** (`...?sslmode=require`).
2. Salin `.env.example` → `.env`, isi `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`.
3. Buat tabel + isi data awal (admin di tabel `users` opsional bila sudah memakai ADMIN_* di hosting):
   ```bash
   npm install
   npm run db:init        # roster + SIMPER dari data/seed.json (jika ada)
   # npm run db:demo      # opsional: tambah data kesehatan DEMO (fiktif)
   ```
4. Tambah user lain: `npm run user:add -- budi passwordkuat123 viewer` (role `admin` = boleh ubah data, `viewer` = hanya lihat).

## 2. Jalankan lokal
```bash
npm run dev      # http://localhost:3000
npm test
```

## 3. GitHub
Gunakan repo **Private**. `data/seed.json` (nama + NRP asli) sudah di `.gitignore`; jangan di-commit.
```bash
git init && git add . && git commit -m "Integrated People Dashboard"
git branch -M main
git remote add origin https://github.com/USERNAME/integrated-people-dashboard.git
git push -u origin main
```

## 4. Wasmer Edge
Wasmer menjalankan Node.js (beta) dengan template Express: `npm start` dan port dari `PORT`.
```bash
wasmer login
wasmer deploy                    # dari folder project; ikuti prompt (aplikasi Node.js)
wasmer app secrets create DATABASE_URL "postgresql://...sslmode=require"
wasmer app secrets create SESSION_SECRET "<string acak 32+ karakter>"
wasmer app secrets create NODE_ENV "production"
wasmer deploy                    # deploy ulang agar secret terbaca
```
Secret juga bisa diisi lewat dashboard Wasmer (App → Settings → Secrets).
Cek halaman utama, login, lalu coba ubah satu data.

## Jika muncul "Error 500" di Wasmer
1. Buka `https://<app-anda>.wasmer.app/api/health`. Server sengaja tetap hidup saat konfigurasi salah dan menampilkan penyebabnya
   (mis. `Secret belum diisi: DATABASE_URL`, atau `db:false` + pesan koneksi Neon).
2. Lihat log: `wasmer app logs <nama-app>`.
3. Pastikan secret sudah dibuat **dan app di-deploy ulang**: `wasmer app secrets list`, lalu `wasmer deploy`.
4. Pastikan `DATABASE_URL` berakhiran `?sslmode=require` dan `npm run db:init` sudah dijalankan (tabel ada).

## Efek visual (60fps)
Navbar & logo bergaya timbul 4D (lapisan bayangan, tilt mengikuti kursor, kilau bergerak), latar aurora + partikel, kartu miring 3D, tombol magnetik + riak klik, jejak kilau kursor, bar progres scroll, animasi masuk per tab dan hitung-naik angka KPI.
- Hanya properti `transform`/`opacity` yang dianimasikan, satu loop `requestAnimationFrame`, partikel otomatis dikurangi bila frame melambat.
- Tekan **F** (atau buka `?fps`) untuk menampilkan penghitung fps.
- Dimatikan otomatis pada pengaturan OS "kurangi gerakan"; efek kursor tidak aktif di layar sentuh.

## Keamanan
- Data kesehatan + NRP = data pribadi: pakai HTTPS (otomatis di Wasmer), password kuat, role `viewer` untuk yang hanya melihat.
- Cookie login `HttpOnly`, `SameSite=Lax`, `Secure` saat `NODE_ENV=production`; login dibatasi 5 percobaan/10 menit.
- Setiap perubahan tercatat di tabel `audit_log`.

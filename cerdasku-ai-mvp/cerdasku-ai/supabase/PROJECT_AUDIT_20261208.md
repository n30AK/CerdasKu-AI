# Audit proyek Supabase CerdasKu · 2026-12-08

Status: **baca-saja**. Tidak ada DDL, DML, migrasi, atau perubahan konfigurasi yang dijalankan
terhadap proyek. Semua angka di bawah berasal dari query katalog dan hitungan baris pada proyek
`fjofliedfngkipqotbhn` (organisasi `hsfznncorzrqxzrmkdlj`, region `ap-northeast-1`,
status `ACTIVE_HEALTHY`).

Dokumen ini menjawab satu pertanyaan: **apakah migrasi `20261206090000_limit_student_data_access.sql`
aman diterapkan seperti apa adanya?** Jawabannya: mekanismenya aman, tetapi *efeknya* akan
melumpuhkan aplikasi yang sedang live. Baca bagian 2 sebelum menerapkannya.

## 1 · Fakta proyek

| Hal | Nilai |
|---|---|
| Migrasi tercatat di database | 7 (`20261205130623` … `20261206015029`) |
| Migrasi di repositori | 8 → **`20261206090000_limit_student_data_access` belum diterapkan** |
| Baris `auth.users` | 1 |
| Baris `public.profiles` | 1 |
| Baris `public.attempts` | 0 |
| Baris `public.catalog_practice_events` | 0 |
| Baris `public.questions` | 4 (konten contoh, bukan bank soal) |
| RLS aktif di 15 tabel `public` | ya, semua |
| `disable_signup` | **true** (pendaftaran ditutup) |
| `mailer_autoconfirm` | false, dan `smtp_host` kosong → email konfirmasi tidak terkirim |
| Site URL Auth | `https://n30ak.github.io/CerdasKu-AI/cerdasku-ai-mvp/cerdasku-ai/demo/auth-callback.html` |

Implikasi: proyek ini masih **prototipe**. Satu pengguna uji, tanpa data siswa, dan alur
daftar/masuk mati karena signup ditutup sementara SMTP belum diisi. Jangan anggap deployment
Pages sebagai "aplikasi siap siswa"; halaman live hanya shell statis ditambah jalur sync yang
belum pernah dilewati pengguna nyata.

## 2 · Temuan yang mengubah keputusan deploy

### 2.1 (P0) Migrasi akan memutus `/rest/v1/subjects` milik Android

`android/app/src/main/java/id/cerdasku/data/SupabaseRest.kt` memanggil
`GET /rest/v1/subjects?select=id,name,icon,color` dengan token siswa. Migrasi menjalankan
`revoke all on table public.subjects … from authenticated` dan hanya memberi kembali
`profiles, attempts, topic_progress, student_badges` serta insert/select `catalog_practice_events`.

Akibatnya katalog ujian di aplikasi Android langsung gagal `permission denied` setelah migrasi.
Web tidak terpengaruh karena memakai `exam-bank.js` lokal.

**Pilihan sebelum deploy (pilih satu, jangan diam-diam):**

1. tambahkan `grant select on public.subjects to authenticated;` ke migrasi, lalu uji ulang suite; atau
2. pindahkan Android ke bank lokal seperti web dan hapus panggilan itu lebih dulu.

Sampai salah satu dikerjakan, migrasi **tidak boleh** diterapkan ke proyek mana pun.

### 2.2 (P0) `handle_new_user()` dan `update_topic_progress()` masih bisa dipanggil `anon`

Keduanya `SECURITY DEFINER` dan `has_function_privilege('anon', …)` = true. Migrasi memang
mencabutnya (`revoke all on function … from public, anon, authenticated`), tetapi PostgREST
tidak mengekspos fungsi trigger sebagai RPC — jadi ini bukan jalur serang praktis hari ini.
Tetap dicatat sebagai gerbang: `EXECUTE` untuk `anon` pada fungsi trigger adalah sisa grant
default yang seharusnya tidak ada, dan pengecekan `post_hardening_security_checks.sql` menutupnya.

`public.is_staff()` juga `SECURITY DEFINER` dan dapat dipanggil `anon`. Fungsi ini hanya
membaca `profiles` milik `auth.uid()`, jadi tidak membocorkan data; biarkan, tetapi ketahui
bahwa `anon` bisa memanggilnya.

### 2.3 (P0) `TRUNCATE` masih terbuka untuk `anon`

`has_table_privilege('anon','public.profiles','truncate')` = true (dan pada 14 tabel lain).
RLS **tidak** melindungi `TRUNCATE`. Hari ini tidak bisa dieksploitasi lewat PostgREST, tetapi
ini alasan konkret kenapa migrasi §2 ada; jangan menunda bagian `revoke truncate, trigger,
references` hanya karena bagian lain bermasalah.

### 2.4 (P1) `is_staff()` bisa jadi jalan eskalasi `siswa` → `guru`

Kebijakan `read …`/`admin manage …` untuk konten memakai `is_staff()`, yang membaca
`profiles.role` lewat fungsi `SECURITY DEFINER`. `authenticated` punya `UPDATE` pada kolom
`full_name, school, grade, avatar_url` saja, jadi menaikkan `role` sendiri saat ini tertutup.
Namun tidak ada kebijakan atau trigger yang mengunci `role` secara eksplisit: satu grant kolom
yang keliru di masa depan langsung berarti "siswa bisa mengubah semua konten". Pertimbangkan
trigger penjaga `role` sebagai pertahanan berlapis.

### 2.5 (P1) Pengaturan Auth belum siap untuk pengguna nyata

`disable_signup = true`, `smtp_host` kosong, dan `mailer_autoconfirm = false` berarti tidak ada
yang bisa mendaftar, dan email konfirmasi/pemulihan tidak akan pernah terkirim. Ini konsisten
dengan status prototipe, tetapi harus ditutup sebelum undangan siswa pertama.

## 3 · Yang sudah benar

- RLS aktif di seluruh 15 tabel `public`; tidak ada tabel publik tanpa RLS.
- Jalur data siswa yang benar-benar dipakai klien — `profiles` (baca, ubah 4 kolom) dan
  `catalog_practice_events` (baca/tulis baris sendiri) — sudah bergantung pada RLS, bukan
  pada grant lebar.
- Tidak ada anggota role yang bisa dipakai `anon`/`authenticated` untuk `SET ROLE`
  (arah yang berbahaya kosong). Yang ada hanya arah sebaliknya: `postgres`,
  `authenticator`, `supabase_realtime_admin` yang memegang peran API — normal di Supabase.
- Kunci yang dipakai browser adalah publishable key; tidak ada service key di repo maupun di
  build Android.

## 4 · Koreksi terhadap asumsi lama

Sebelumnya workspace ini mencatat "konektor Supabase menunjuk organisasi lain
(`PT-Axioma-Nusantara`), bukan CerdasKu". Setelah konektor dinyalakan ulang, `list_projects`
hanya mengembalikan **satu** proyek: `CerdasKu AI` (`fjofliedfngkipqotbhn`) di organisasi
`hsfznncorzrqxzrmkdlj`. Proyek lain tidak lagi terlihat. Karena itu audit ini bisa dilakukan,
tetapi tetap baca-saja.

`DEPLOYMENT_RUNBOOK.md` masih memuat peringatan lama itu. Pertahankan sebagai peringatan umum
"jangan menyentuh proyek yang bukan target", tetapi jangan jadikan alasan menganggap proyek
CerdasKu tidak dapat diakses.

## 5 · Langkah berikutnya, berurutan

1. Putuskan §2.1 (grant `subjects` atau hentikan pemakaiannya di Android). Tanpa ini, jangan deploy.
2. Terapkan migrasi §2 (revoke `truncate/trigger/references`) — bagian ini aman dan menutup
   risiko nyata — boleh dipisah dari perubahan kebijakan lain bila perlu.
3. Isi SMTP + buka signup terkontrol, lalu uji satu akun siswa uji dari web dan Android.
4. Siapkan staging dengan akun sintetis, jalankan `http-isolation-check.cjs` di sana.
5. Baru pertimbangkan produksi; gerbang lain di `RELEASE_CHECKLIST.md` tetap terbuka.

Catatan kejujuran: audit ini hanya membaca katalog dan konfigurasi. Tidak ada pengujian HTTP
dengan token nyata, tidak ada uji beban, dan tidak ada uji perangkat. Itu tetap pekerjaan
terpisah yang belum selesai.

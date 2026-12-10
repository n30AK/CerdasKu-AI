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

### 2.1 (P0, sudah diputuskan) Migrasi sempat akan memutus `/rest/v1/subjects` milik Android

`android/app/src/main/java/id/cerdasku/data/SupabaseRest.kt` memanggil
`GET /rest/v1/subjects?select=id,name,icon,color` dengan token siswa. Versi pertama migrasi
menjalankan `revoke all on table public.subjects … from authenticated` dan hanya memberi kembali
`profiles, attempts, topic_progress, student_badges` serta `catalog_practice_events`. Katalog ujian
di aplikasi Android akan langsung gagal `permission denied`. Web tidak terpengaruh karena memakai
`exam-bank.js` lokal.

**Keputusan: pertahankan klien, bukan mencabut aksesnya.** `migrations/20261206090000_limit_student_data_access.sql`
sekarang memberi `grant select on public.subjects to authenticated;` dengan alasan tertulis di
berkasnya. Ini aman karena:

- isi `subjects` adalah konten bersama (judul mapel), bukan data pribadi;
- policy `read subjects` tetap membatasi baris ke `auth.role() = 'authenticated'`;
- `anon` tidak mendapat apa pun — tetap `permission denied` untuk semua tabel;
- tabel konten lain (`topics`, `materials`, `questions`, `quizzes`, `badges`, …) tetap dicabut
  penuh untuk `authenticated`; hanya `subjects` yang dikembalikan.

Kalau Android kelak pindah ke katalog lokal seperti web, grant ini bisa dicabut lagi dan
`tests/isolation.test.cjs` akan menunjukkannya sebagai kegagalan yang disengaja.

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

## 4b · Bukti yang sudah dikumpulkan untuk deploy

Tiga hal yang sebelumnya hanya berupa niat kini punya bukti yang bisa diperiksa:

| Bukti | Cara | Status |
|---|---|---|
| Pemeriksaan metadata pra-deploy | `read_only_security_checks.sql` dijalankan baca-saja pada proyek | **lulus** — RLS, grant tabel event katalog, grant kolom profil, dan grant RPC penilaian semuanya sesuai harapan |
| Migrasi pada tata letak grant produksi | `tests/production_layout.test.cjs` menyusun ulang grant persis seperti yang terbaca di proyek (bukan perkiraan `default privileges`), lalu menerapkan migrasi asli | **lulus** — termasuk verifikasi fail-closed di dalam migrasi dan `post_hardening_security_checks.sql` |
| Bukti rollback | `tests/pre_deployment_grants_snapshot.sql` mencetak 29 baris `grant …` siap tempel | **tersedia**, dan tes membuktikan baris itu bisa diputar ulang setelah migrasi |

`isolation.test.cjs` tetap berguna, tetapi ia memakai `default privileges` yang seragam untuk semua tabel. Produksi tidak seragam: `profiles`/`attempts`/`topic_progress` hanya memegang
`REFERENCES, SELECT, TRIGGER, TRUNCATE`, sedangkan `catalog_practice_events` hanya `INSERT, SELECT`.
`production_layout.test.cjs` menutup celah itu.

Yang **belum** dibuktikan dan tidak bisa saya buktikan dari sini: JWT nyata lewat PostgREST,
perilaku perangkat, uji beban, dan pemulihan sungguhan dari `pg_dump` (butuh database target).

## 5 · Langkah berikutnya, berurutan

1. ~~Putuskan §2.1~~ — selesai: grant `subjects` untuk `authenticated`, dengan tes regresi.
2. Terapkan migrasi §2 (revoke `truncate/trigger/references` + isolasi data siswa) — bagian ini
   aman dan menutup risiko nyata — boleh dipisah dari perubahan kebijakan lain bila perlu.
3. Isi SMTP + buka signup terkontrol, lalu uji satu akun siswa uji dari web dan Android.
4. Siapkan staging dengan akun sintetis, jalankan `http-isolation-check.cjs` di sana.
5. Baru pertimbangkan produksi; gerbang lain di `RELEASE_CHECKLIST.md` tetap terbuka.

Catatan kejujuran: audit ini hanya membaca katalog dan konfigurasi. Tidak ada pengujian HTTP
dengan token nyata, tidak ada uji beban, dan tidak ada uji perangkat. Itu tetap pekerjaan
terpisah yang belum selesai.

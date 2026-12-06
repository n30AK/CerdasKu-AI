# Gerbang menuju peluncuran CerdasKu

**Status: prototipe untuk demo internal dengan data fiktif, belum siap untuk pelajar sungguhan atau peluncuran publik.** Checklist ini adalah rencana kerja, bukan sertifikasi keamanan. Simpan bukti pengujian (versi/commit, tanggal, perangkat, hasil dan penanggung jawab) tanpa kata sandi, token, isi percakapan, atau data siswa.

## Urutan prioritas dan bukti minimum

| Prioritas | Sasaran dan urutan kerja | Bukti / keputusan sebelum melanjutkan |
|---|---|---|
| **P0 · tahan data nyata** | Batasi akses data; selesaikan desain privasi anak dan penghapusan; buat staging terpisah. Migrasi isolasi dan tesnya sudah disiapkan **lokal**, belum diterapkan di proyek terhubung. | Pemilik menyetujui hilangnya akses lintas siswa bagi guru/admin; backup & restore berhasil; tes lintas pengguna/JWT/HTTP dan audit independen lulus. Lihat `supabase/README.md`. |
| **P0 · akun aman** | Verifikasi domain dan callback, atur SMTP di dashboard penyedia, perlindungan signup dan sesi. Site URL HTTPS Pages sudah diatur; SMTP belum. | Bukti signup, verifikasi, reset, expiry dan sinkronisasi pada akun/perangkat uji; tinjauan abuse dan kebijakan sandi server. |
| **P1 · kualitas belajar** | Tugaskan guru memeriksa seluruh soal, materi, kunci, pembahasan, suara dan hak sumber. Antrean dapat diekspor dari `demo/scripts/catalog-review.cjs`. | Review manusia dan hak pakai terdokumentasi; `npm run check:release-catalog` lulus untuk metadata katalog **dan** review di luar cakupannya selesai. Saat ini 780 entri masih draf, sehingga gerbang sengaja gagal. |
| **P1 · infrastruktur** | Siapkan gateway HTTPS, kuota dan budget atomik terdistribusi, moderasi, monitoring, backup/restore dan rencana rollback. | Uji abuse, insiden, pemulihan, kebocoran data dan isolasi tenant; persetujuan penanggung jawab operasional/keamanan. |
| **P2 · perangkat & pilot** | Uji browser dan perangkat fisik target, aksesibilitas dan suara; pilot terbatas hanya setelah P0–P1 disetujui. | Laporan per perangkat, hasil perbaikan, consent dan dukungan yang siap, serta sign-off guru, keamanan dan hukum. |
| **P3 · komersial** | Selesaikan bisnis, lisensi, distribusi bertanda tangan dan persyaratan toko/pembayaran sesuai keputusan produk. | Persetujuan pemilik dan penasihat terkait; paket rilis terverifikasi. APK debug bukan produk rilis. |

Urutan ini bukan jaminan keamanan atau persetujuan hukum. Jangan membuka pilot hanya karena satu gerbang otomatis lulus.

## Yang sudah ada dan batasnya

- Logo burung hantu pilihan digunakan di web, favicon/manifest, header Android dan resource launcher adaptive/round; CI memeriksa resource APK debug. Bentuk ikon pada launcher Android nyata dan instalasi web masih perlu dicoba. Manifest bukan bukti bahwa aplikasi bisa diinstal atau bekerja offline pada semua browser; belum ada service worker.
- Akun opsional dan sinkronisasi event contoh diuji dengan server simulasi. Pemeriksaan metadata RLS/grant lama lulus pada proyek terhubung, tetapi tidak memeriksa akses staf global atau semua hak DDL. Migrasi privasi baru dan tes siswa A/B, staf, anon dan service-role baru diuji **offline** dengan PGlite PostgreSQL 17 dan Auth tiruan; migrasi belum diterapkan pada proyek terhubung. Ini **bukan** bukti login, alur HTTP RLS semua peran, atau sinkronisasi lintas perangkat nyata. Pemeriksaan ukuran `jsonb` sintetis tanpa data pengguna tersedia di `supabase/tests/catalog_import_jsonb_size_checks.sql`.
- API menolak tanpa Auth, membatasi request secara **per proses**, menghindari redirect kredensial dan menambahkan `no-store` untuk API. Perubahan lokal halaman siswa melarang inline script/handler lewat CSP statis dan header FastAPI; tes Chromium memverifikasi penolakannya. Versi yang telah diterbitkan belum menyertakan perubahan ini. Style masih mengizinkan inline, koneksi masih mencakup `*.supabase.co`, dan CSP bukan audit XSS. Jangan mengekspos server pengembangan sebagai produksi.
- Pilihan **Keluar & hapus data lokal** menghapus cache progres dan memori Nara untuk akun aktif di perangkat tersebut setelah konfirmasi. Antrean yang belum terkirim dapat hilang. Ini **tidak** menghapus akun/data cloud, data tamu atau data perangkat lain; tab web lain dapat menyimpan ulang cache. Kegagalan hapus/pencabutan sesi ditampilkan.
- Studio editorial memiliki simulasi browser dan pilot SQLite satu server opsional dengan peran yang diprovisikan operator, draf, review independen, keputusan penerbit, riwayat dan tugas berkala. Hanya materi pilot terbit yang masuk feed Baca web; soal, Android dan katalog bawaan belum terhubung. Diagram pengguna fiktif dan sertifikat hanya CONTOH / BELUM DITERBITKAN. Belum ada penerbitan sertifikat, analitik nyata atau pembayaran. Lihat `admin-dashboard/README.md`.
- Katalog berisi 627 soal dan 153 materi pendek contoh orisinal **draf**, termasuk 50 bacaan, 50 SNBT dan 50 OSN. Dari soal tersebut 384 adalah variasi angka lama; 123 materi baru masing-masing memiliki satu soal orisinal. UMPTN historis, SNBT 2026 dan OSN tetap berbeda; bukan arsip soal resmi atau silabus lengkap. TTS adalah suara sintetis perangkat, bukan rekaman manusia. Perubahan web lokal menambahkan pengingat uji internal dan data uji; ini bukan penghalang teknis bagi pengguna publik untuk mendaftar.

## Wajib sebelum pilot dengan pelajar sungguhan

### 1. Domain, akun dan email — pemilik produk / admin Supabase

- [ ] Pilih domain HTTPS dan hosting tetap untuk pilot/produksi; tinjau ulang `site_url` dan allowlist redirect di Auth. Saat ini callback GitHub Pages sudah terbit dan Site URL menunjuk ke sana; ini belum menggantikan keputusan domain/hosting produksi.
- [ ] Siapkan dan verifikasi SMTP/transaksional, alamat pengirim, domain, dan pengiriman email. Admin memasukkan rahasia langsung di dashboard penyedia; jangan taruh kredensial dalam Git, APK atau chat.
- [ ] Setelah SMTP siap, uji **pemulihan kata sandi** end-to-end pada web dan Android. Form dan callback saat ini baru diuji dengan Auth tiruan; tautan nyata dan pengiriman email belum diverifikasi. Uji signup, verifikasi, kirim ulang, login, kedaluwarsa, refresh/rotasi, logout online/offline, akun belum terverifikasi, dan akun berbeda di dua perangkat.
- [ ] Terapkan kebijakan sandi dan perlindungan signup/rate di **server**, bukan hanya validasi form. Saat pemeriksaan proyek, signup email aktif, minimum sandi Auth 6 karakter dan CAPTCHA tidak aktif; minimum 8 di UI dapat dilewati lewat API. Tinjau pencegahan abuse dan pembatasan email, serta putuskan apakah signup perlu ditutup sampai pilot siap.
- [ ] Verifikasi alur impor tamu, antrean offline, tab/perangkat bersamaan, konflik dan kegagalan penyimpanan; pastikan pengguna memahami bahwa progres contoh dapat dimodifikasi dan bukan nilai resmi.

### 2. Privasi dan keamanan anak — pemilik produk / penasihat hukum / keamanan

- [ ] Rancang dan uji **penghapusan akun dan data cloud mandiri**: otorisasi/reauth, konfirmasi, sesi, data terkait, penyedia, backup, retensi, bukti penyelesaian dan kanal dukungan. Tes sintetis membuktikan referensi `materials.created_by`, `quizzes.created_by` dan `agent_logs.student_id` dapat menghalangi penghapusan Auth; putuskan hapus/anonimisasi sesuai kebijakan dan uji sebelum mengubah FK. Hapus lokal bukan penghapusan akun. Jangan gunakan data siswa sebelum prosedur tersedia.
- [ ] Tulis kebijakan privasi dan retensi yang sesuai yurisdiksi, usia, persetujuan orang tua/wali bila diperlukan, penanganan permintaan penghapusan, serta pembatasan pengumpulan data. Tinjau penyedia AI/TTS, retensi, lokasi pemrosesan, kontrak dan cara melaporkan konten tidak aman.
- [ ] Audit RLS dan hak seluruh tabel/fungsi dengan akun siswa A/B, guru, admin, anon dan server; tes akses lintas akun melalui HTTP dengan token nyata. **Live:** `guru` dan `admin` masih staf global yang dapat membaca profil/progres; grant default mencakup `TRUNCATE`/`TRIGGER`/`REFERENCES` untuk anon/authenticated pada 14 tabel. Migrasi lokal menutupnya dalam tes sintetis, namun perlu persetujuan dampak, staging, backup/restore dan penerapan terkontrol. Skrip HTTP hanya-baca untuk staging tersedia tetapi belum dijalankan dengan token nyata; uji write/service-role tetap diperlukan. RLS tidak membatasi `TRUNCATE`; jalur eksploitasi HTTP belum dibuktikan. Desain izin per sekolah tetap diperlukan sebelum data nyata.
- [ ] Lakukan audit keamanan aplikasi/XSS, dependency/secret scanning dan uji penetrasi. Web memakai penyimpanan lokal tanpa enkripsi; token berada di `sessionStorage` dan rentan jika terjadi XSS. Perubahan CSP lokal memblokir inline script tetapi masih mengizinkan style inline dan wildcard subdomain Supabase; tinjau, terbitkan dan terapkan header/allowlist yang lebih ketat pada hosting produksi.

### 3. AI dan operasi — penanggung jawab infrastruktur

- [ ] Pasang gateway HTTPS dengan batas ukuran, rate, concurrency dan budget yang **atomik serta terdistribusi**, pengaturan proxy tepercaya, pemantauan biaya, alarm dan pemutus layanan. Batas prototipe hilang saat restart dan tidak dibagi antar-worker.
- [ ] Siapkan moderasi masukan/keluaran, respons aman untuk anak, penanganan insiden dan review manusia. Uji penyedia model dengan akun uji dan persetujuan; Android masih memakai jawaban lokal. Jangan menjanjikan jawaban selalu benar atau pencarian internet.
- [ ] Siapkan environment terpisah, rahasia server, backup, uji pemulihan, deployment/rollback, pemantauan ketersediaan dan log minimum tanpa token, kata sandi atau isi chat. Periksa pengaturan dan praktik retensi proxy maupun penyedia.

### 4. Materi, aksesibilitas dan perangkat — guru / QA

- [ ] Guru meninjau isi, kunci, pembahasan, peta silabus dan naskah TTS setiap materi/soal; dokumentasikan reviewer, tanggal dan perbaikan. Periksa izin setiap sumber dan arsip sebelum penggunaan ulang. Ekspor antrean dan jalankan gerbang metadata katalog seperti dijelaskan di `demo/README.md`.
- [ ] Jalankan `demo` `npm test`, tes browser, `supabase/tests` `npm test`, tes API dan CI Android pada commit rilis. Ikuti `android/TESTING.md`: uji launcher dengan beberapa bentuk ikon, layar kecil/rotasi/font besar/TalkBack, offline/retry, dan suara Indonesia nyata termasuk pelafalan rumus. Catat kegagalan dan perbaikan, bukan hanya build.
- [ ] Uji instalasi web/ikon, navigasi, keyboard/screen reader dan akun pada browser/perangkat target melalui domain HTTPS. Evaluasi kebutuhan offline web dan service worker secara terpisah.

### 5. Studio, sertifikat dan pendanaan — pemilik produk / guru / penasihat hukum

- [ ] Ganti pilot satu server dengan desain otorisasi least-privilege dan isolasi tenant teruji pada seluruh backend/Supabase; minta audit keamanan independen, MFA, pemisahan tugas nyata, backup/restore, retensi, audit antiubah dan pengawasan operator. Role Studio tidak memperbaiki role guru/admin global lama.
- [ ] Tetapkan penanggung jawab kurikulum, bukti lisensi/hak pakai, kapasitas review berkala, SLA/eskalasi, koreksi/penarikan, dan rencana distribusi ke Android/bank soal. Jalankan penjadwal dan pantau kegagalan; jatuh tempo tidak menarik konten secara otomatis.
- [ ] Tentukan definisi dan tujuan metrik, ambang agregasi, hak akses, penilaian risiko anak, privasi default, consent yang sesuai, retensi dan penghapusan sebelum menghubungkan analitik siswa. Jangan gunakan progres yang dilaporkan klien sebagai nilai resmi atau untuk memprediksi individu.
- [ ] Sebelum menerbitkan sertifikat CerdasKu nonformal: setujui kriteria, bukti penyelesaian dan peninjauan manusia; verifikasi identitas dan otoritas penerbit; bangun verifikasi, nomor, koreksi/pencabutan, retensi dan perlindungan data; lakukan telaah hukum. Contoh saat ini tidak memiliki fitur tersebut dan bukan ijazah/kompetensi resmi.
- [ ] Jika monetisasi dipilih, telaah izin usaha/PSE, kontrak dan lisensi kontributor/aset, pajak, hak konsumen, donasi/iklan serta perlindungan anak. Jangan aktifkan iklan berbasis profil anak atau menjual data; review sponsor dan konflik editorial. Belum ada pembayaran/donasi/iklan aktif.

### 6. Rilis Android dan operasional toko — pemilik produk

- [ ] Tentukan application ID, versi/versionCode dan nama; buat AAB release, kelola signing key atau Play App Signing dengan aman, dan uji upgrade serta pemulihan. APK CI adalah **debug**, bukan release bertanda tangan.
- [ ] Siapkan identitas toko, dukungan, kebijakan privasi, data safety, persyaratan anak dan pengujian distribusi sesuai kebijakan toko **pada waktu rilis**. Mulai dari pengujian terbatas setelah gerbang di atas disetujui.

## Keputusan/input yang masih dibutuhkan

Domain HTTPS yang dikuasai, penyedia email/SMTP dan administrator yang dapat mengonfigurasinya; pemilik kebijakan anak/privasi dan prosedur penghapusan; guru/reviewer konten; perangkat Android dan browser target; pilihan penyedia/model dan anggaran bila AI daring akan dipakai; serta akun dan pengaturan distribusi/signing toko. Jangan mengirim rahasia melalui percakapan ini.

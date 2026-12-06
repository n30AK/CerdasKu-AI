# CerdasKu AI

**Dari Siswa Biasa Jadi Siswa Berprestasi** — ruang belajar SMA/sederajat yang menggabungkan latihan terarah, trik yang menjelaskan alasan, literasi ringkas, dan AI tutor yang suportif.

> **Status: MVP prototype.** Web dan Android dapat mencoba Nara dalam mode contoh lokal. AI generatif web bersifat opsional dan memerlukan akun, backend satu origin, serta model yang dikonfigurasi; belum diuji dengan penyedia nyata. API kini memiliki gerbang Auth dan batas dasar per proses, tetapi belum siap produksi. Studio admin memiliki simulasi lokal dan pilot editorial server opsional yang belum siap produksi; diagram pengguna dan sertifikat hanya contoh. Tidak ada jaminan prestasi.

Tampilan siswa menggunakan identitas CerdasKu orisinal, logo burung hantu 3D pilihan, dan pola kartu/progres umum, dengan panduan awal opsional dan navigasi seluler. Ilustrasi beranda dibuat untuk proyek ini; aset atau kode Justinmind/TrackTV tidak disalin. Akun email Supabase dan sinkronisasi progres latihan contoh tersedia secara opsional; mode tamu tetap terpisah. Verifikasi email memerlukan penyiapan domain/SMTP sebelum penggunaan umum.

## Kejutan produk: belajar seperti naik level

CerdasKu tidak hanya memberi materi. Setiap sesi dirancang dalam putaran singkat: **coba soal → temukan miskonsepsi → lihat penjelasan visual/teks/suara → ulangi dengan soal serupa → rayakan progres**. Arah produk: sekitar **70% latihan dan 30% penjelasan**, dengan tingkat kesulitan yang menyesuaikan penguasaan siswa.

### Pengalaman siswa
- **Misi 10 menit** dengan target kecil, XP, streak, lencana, dan refleksi tanpa menghukum siswa yang terlewat.
- **Latihan pilihan siswa** dan pembahasan yang menyoroti alasan, bukan hanya tanda benar/salah. Penyesuaian kesulitan otomatis masih rencana.
- **Trik cepat yang bertanggung jawab**: langkah ringkas, contoh, asumsi, serta jebakan umum. Trik membantu konsep—bukan menggantikan pemahaman.
- **Dua cara berdampingan**: langkah umum dan cepat disorot, lalu hubungan, alasan, dan batas berlaku ditampilkan; semua pemetaan contoh masih memerlukan review guru.
- **Nara, tutor interaktif**: ilustrasi burung hantu, pilihan format yang dapat berubah, suara sintetis pilihan perangkat, pertanyaan mengingat, dan memori lokal yang bisa dihapus. Respons lokal terbatas; AI daring web memerlukan konfigurasi dan persetujuan.
- **Literasi dan suara**: penjelasan asal trik dapat dibacakan dengan text-to-speech (TTS) bahasa Indonesia dari browser/perangkat; tidak perlu menyiapkan rekaman. Ketersediaan suara bergantung pada perangkat.
- **Pengulangan berjeda di web**: jadwal contoh berdasarkan jawaban; Android belum menampilkan jadwal ini.
- **Bank kelas X–XII**: masing-masing 90 contoh soal, filter kelas/mapel, dan tiga materi matematika (satu per kelas).
- **PTN & SNBT**: 157 soal contoh, terdiri dari 64 contoh pada tujuh subtes SNBT 2026 dan 93 latihan mapel umum, serta 50 materi SNBT ringkas. Peta UMPTN bersifat historis; arsip soal resmi belum tersedia.
- **OSN**: 150 contoh latihan pengantar–menengah dan 50 materi ringkas pada sembilan bidang. Peta hanya ringkasan; praktikum, pemrograman dan uraian belum disimulasikan.
- **Baca**: 50 bacaan ringkas dengan konsep, contoh, batas, dan masing-masing satu soal terkait, tersedia di web dan Android. Pencarian dan kategori membantu menjelajahi; materi Studio terbit merupakan feed web terpisah.
- **Alur materi**: gunakan filter, baca konsep dan contoh, kerjakan soal terkait, lalu bandingkan strategi dan dengarkan ringkasan TTS. Katalog memiliki 627 soal dan 153 materi contoh orisinal **draf**, belum ditinjau guru; 384 soal lama merupakan variasi angka dari 64 konsep. Ada 123 materi baru yang ditulis per topik, masing-masing dengan satu latihan baru.

### Pengalaman guru/admin
Tautan **Studio admin** tersedia pada sidebar web (di ponsel: **Lainnya**), dan pada Android **Lainnya → Studio admin · simulasi** membuka [Studio di browser](https://n30ak.github.io/CerdasKu-AI/cerdasku-ai-mvp/cerdasku-ai/admin-dashboard/). Saat dilayani backend, tautan web menuju `/studio/`; versi statis membuka simulasi lokal. Studio menyediakan draf materi/soal, review independen, keputusan penerbit yang berbeda, riwayat versi, sumber/hak pakai, dan jadwal pemeriksaan. AI hanya asisten draf. Diagram pengguna sepenuhnya simulasi dan tidak membaca data siswa; sertifikat hanya contoh belum diterbitkan. Pilot satu server belum memiliki isolasi sekolah atau keamanan enterprise.

## Struktur workspace

```text
cerdasku-ai/
├── README.md
├── demo/                           # prototype siswa: latihan dan pengulangan lokal
│   ├── index.html
│   ├── progress.js
│   ├── tutor-memory.js / tutor-speech.js / tutor-ui.js # memori lokal, suara, UI Nara
│   ├── comparison-ui.js / comparison.css # dua cara, asal trik dan TTS
│   ├── catalog-ui.js / exam-bank.js # katalog kelas, UMPTN/PTN dan OSN offline
│   ├── human-audio.js              # manifest rekaman untuk web (saat ini kosong)
│   └── test/                       # tes logika dan interaksi demo
├── content/exam-bank.json          # sumber bersama web dan Android
├── content/human-audio.json        # manifest rekaman bersama (saat ini kosong)
├── admin-dashboard/                # Studio simulasi + pilot editorial; lihat README
├── android/                        # project Kotlin + Jetpack Compose
│   ├── README.md
│   └── app/src/main/java/id/cerdasku/
│       ├── MainActivity.kt
│       └── data/SupabaseRest.kt
├── supabase/
│   ├── schema.sql                  # tabel, RLS, auth trigger, RPC grading aman
│   └── seed.sql                    # topik, trik, soal, lencana contoh
├── ai-agents/
│   ├── agents.py / security.py     # API dan batas dasar + spesialis + RAG lokal
│   ├── studio.py / studio_api.py   # alur editorial pilot, mati secara default
│   ├── requirements.txt
│   └── .env.example
└── knowledge-base/knowledge-base.md # konten demo dan kebijakan kurasi
```

## Coba sekarang

- Buka `cerdasku-ai-mvp/cerdasku-ai/demo/index.html` untuk menjelajahi pengalaman siswa.
- Buka `cerdasku-ai-mvp/cerdasku-ai/admin-dashboard/index.html` untuk mencoba Studio dalam **simulasi lokal**. Untuk pilot server opsional dengan akun uji dan langkah editor → peninjau → penerbit, lihat [`admin-dashboard/README.md`](cerdasku-ai-mvp/cerdasku-ai/admin-dashboard/README.md).
- Mode tamu dapat dicoba tanpa akun. Web menyimpan progres tamu di browser; Android menyimpannya hanya selama sesi. Masuk ke akun opsional untuk menyelaraskan progres contoh web/Android; impor tamu harus dipilih secara eksplisit. Detailnya ada di `cerdasku-ai-mvp/cerdasku-ai/demo/README.md` dan `cerdasku-ai-mvp/cerdasku-ai/android/README.md`.

### Tes demo siswa

```bash
cd cerdasku-ai-mvp/cerdasku-ai/demo
npm ci
npm test
```

Tes memerlukan Node.js 18+. Tes web mencakup progres, sinkronisasi dengan server simulasi, perbandingan dan callback TTS simulasi. CI membangun Android, menjalankan unit test dan menguji navigasi pada emulator; ini bukan uji perangkat fisik, TalkBack, atau suara nyata. Kebijakan RLS proyek juga diuji terpisah dalam transaksi yang dibatalkan; login email end-to-end masih perlu diuji.

## Setup dasar

### 1) Supabase
1. Untuk proyek baru, jalankan seluruh `supabase/migrations/` secara berurutan sekali; jangan menjalankan `schema.sql`/`seed.sql` lagi di samping migrasi awal.
2. Konfigurasikan URL situs dan SMTP Supabase untuk verifikasi email, lalu uji dengan akun terpisah sebelum digunakan siswa.
3. Naikkan role guru/admin hanya melalui SQL Editor/backend tepercaya; **jangan menerima role dari form publik**.
4. Lihat `supabase/README.md` dan `android/README.md` untuk keamanan serta konfigurasi klien.

Skema menyembunyikan kunci jawaban dari query siswa langsung. Siswa mengambil prompt lewat RPC `get_question_for_student`, lalu jawaban diperiksa server-side oleh `submit_answer`. Tinjau RLS dan uji dengan akun siswa/guru/admin sebelum data nyata dipakai.

### 2) Android
Buka folder `android/` di Android Studio (JDK 17, Android SDK 35) lalu jalankan aplikasi. Akun opsional menyinkronkan progres katalog contoh; sesi login disimpan hanya di memori. Android belum menampilkan jadwal ulang atau riwayat harian. Lihat panduan pengujian perangkat di `android/TESTING.md`.

### 3) Multi-Agent API

Untuk menguji AI generatif **secara lokal**, baca `cerdasku-ai-mvp/cerdasku-ai/ai-agents/README.md` dan konfigurasikan Auth Supabase serta kunci model hanya di server:

```bash
cd cerdasku-ai-mvp/cerdasku-ai/ai-agents
python -m venv .venv
# aktifkan virtual environment, lalu:
pip install -r requirements.txt
cp .env.example .env             # isi konfigurasi lokal; jangan commit .env
uvicorn agents:app --host 127.0.0.1 --port 8000
```

Buka `http://localhost:8000/demo/`, masuk akun, dan aktifkan AI daring setelah membaca persetujuan. Agen riset/literasi/progres adalah opsional dan memakai pengetahuan lokal draf, **bukan pencarian internet langsung**. Tanpa model atau Auth yang berfungsi, web memakai respons lokal. Android belum terhubung ke AI daring. Jangan membuka prototipe ini ke publik tanpa pengamanan, moderasi, tata kelola data anak, dan pengujian menyeluruh.

### 4) GitHub

CI menjalankan tes web, tes API dan build Android pada pull request; lihat `.github/workflows/demo-tests.yml` untuk rinciannya.

## Rancangan multi-agent

Router memilih hingga dua spesialis riset, literasi, progres, atau trik berdasarkan permintaan, lalu tutor menyusun jawaban dengan model yang dikonfigurasi. Riset hanya memakai basis pengetahuan lokal draf; progres bersumber dari hitungan latihan yang dilaporkan klien. Hasil model tetap dapat keliru dan memerlukan review guru. Model tidak dilatih ulang dari riwayat; preferensi hanya pilihan yang dapat berubah, bukan diagnosis.

**Penting:** API memverifikasi sesi melalui Supabase Auth dan menerapkan batas ukuran/rate bersifat per proses. Pilihan keluar dengan hapus lokal tidak menghapus akun atau data cloud. Ini belum cukup untuk produksi: masih diperlukan gateway, kuota terdistribusi dan pembatasan biaya, moderasi, HTTPS, perlindungan data anak, kebijakan retensi/penghapusan, serta audit keamanan. Kunci LLM hanya di backend; jangan taruh di APK atau web.

## Tentang pengetahuan dan hak cipta

Tidak aman maupun realistis untuk “menanamkan seluruh internet” tanpa seleksi: konten dapat berhak cipta, tidak akurat, usang, atau tidak sesuai usia/kurikulum. Knowledge base saat ini berisi contoh ringkas. Untuk produksi, gunakan kurikulum resmi yang relevan, materi berlisensi terbuka, atau konten buatan tim; catat URL, lisensi, jenjang, tanggal tinjau, dan reviewer. Tampilkan sumber dan tandai jawaban AI yang belum tervalidasi.

Checklist yang dapat ditindaklanjuti dan hambatan peluncuran ada di [`cerdasku-ai-mvp/cerdasku-ai/RELEASE_CHECKLIST.md`](cerdasku-ai-mvp/cerdasku-ai/RELEASE_CHECKLIST.md). Pemulihan sandi memerlukan deployment callback HTTPS, pengaturan Auth/SMTP, dan uji email nyata; penghapusan akun cloud mandiri belum ada.

## Tahapan produk

| Tahap | Fokus |
|---|---|
| MVP | Autentikasi, onboarding siswa, materi, latihan dasar, dashboard admin terhubung |
| Adaptif | Analisis kesalahan, jalur latihan personal, spaced repetition, aksesibilitas |
| AI terkontrol | Tutor dan generator soal dengan RAG, review manusia, moderasi dan metrik kualitas |
| Skala | Mode persiapan SNBT/ujian, panel guru/orang tua, offline-first, evaluasi hasil belajar |

**Prinsip desain:** 1 layar = 1 tujuan; sesi pendek; akses audio dan teks; jawaban salah memicu bantuan yang baik; istirahat dan progres personal dihargai. Prestasi tumbuh dari latihan yang tepat, umpan balik yang jelas, dan dukungan manusia.

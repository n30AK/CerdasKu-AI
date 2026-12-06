# CerdasKu AI

**Dari Siswa Biasa Jadi Siswa Berprestasi** — ruang belajar SMA/sederajat yang menggabungkan latihan terarah, trik yang menjelaskan alasan, literasi ringkas, dan AI tutor yang suportif.

> **Status: MVP prototype.** Demo web dan layar Android memakai data contoh lokal. Dashboard belum terhubung ke Supabase; API AI adalah development scaffold dan belum memiliki autentikasi. Ini adalah fondasi produk, bukan klaim bahwa AI otomatis menjamin prestasi.

Tampilan siswa menggunakan identitas CerdasKu orisinal dan pola kartu/progres umum, dengan panduan awal opsional dan navigasi seluler. Ilustrasi beranda dibuat untuk proyek ini; aset atau kode Justinmind/TrackTV tidak disalin. Akun email Supabase dan sinkronisasi progres latihan contoh tersedia secara opsional; mode tamu tetap terpisah. Verifikasi email memerlukan penyiapan domain/SMTP sebelum penggunaan umum.

## Kejutan produk: belajar seperti naik level

CerdasKu tidak hanya memberi materi. Setiap sesi dirancang dalam putaran singkat: **coba soal → temukan miskonsepsi → lihat penjelasan visual/teks/suara → ulangi dengan soal serupa → rayakan progres**. Arah produk: sekitar **70% latihan dan 30% penjelasan**, dengan tingkat kesulitan yang menyesuaikan penguasaan siswa.

### Pengalaman siswa
- **Misi 10 menit** dengan target kecil, XP, streak, lencana, dan refleksi tanpa menghukum siswa yang terlewat.
- **Latihan adaptif** dan pembahasan yang menyoroti alasan, bukan hanya tanda benar/salah.
- **Trik cepat yang bertanggung jawab**: langkah ringkas, contoh, asumsi, serta jebakan umum. Trik membantu konsep—bukan menggantikan pemahaman.
- **Dua cara berdampingan**: langkah umum dan cepat disorot, lalu hubungan, alasan, dan batas berlaku ditampilkan; semua pemetaan contoh masih memerlukan review guru.
- **Nara, AI Tutor**: rancangan tutor bahasa Indonesia yang menjelaskan bertahap, memakai analogi, dan menerima pertanyaan tanpa menghakimi.
- **Literasi dan suara**: penjelasan asal trik dapat dibacakan dengan text-to-speech (TTS) bahasa Indonesia dari browser/perangkat; tidak perlu menyiapkan rekaman. Ketersediaan suara bergantung pada perangkat.
- **Pengulangan berjeda**: jadwalkan topik untuk ditinjau lagi berdasarkan jawaban dan keyakinan siswa.
- **Bank kelas X–XII**: masing-masing 90 contoh dengan pilihan jawaban, pembahasan, dan filter kelas/mapel.
- **Bank UMPTN & PTN**: 93 contoh latihan dengan teori dan trik cepat; arsip soal resmi per tahun belum tersedia.
- **OSN**: 102 contoh latihan pengantar–menengah dan 10 materi pada sembilan bidang. Semua bank masih draf dan perlu review guru; 384 contoh adalah variasi angka dari 64 konsep.

### Pengalaman guru/admin
Analitik topik, daftar siswa yang perlu dukungan, pengelolaan materi dan bank soal, antrian review, serta pemantauan kualitas agen. Soal buatan AI tetap draf sampai diverifikasi manusia.

## Struktur workspace

```text
cerdasku-ai/
├── README.md
├── demo/                           # prototype siswa: latihan dan pengulangan lokal
│   ├── index.html
│   ├── progress.js
│   ├── comparison-ui.js / comparison.css # dua cara, asal trik dan TTS
│   ├── catalog-ui.js / exam-bank.js # katalog kelas, UMPTN/PTN dan OSN offline
│   ├── human-audio.js              # manifest rekaman untuk web (saat ini kosong)
│   └── test/                       # tes logika dan interaksi demo
├── content/exam-bank.json          # sumber bersama web dan Android
├── content/human-audio.json        # manifest rekaman bersama (saat ini kosong)
├── admin-dashboard/index.html      # prototype admin: analitik dan CRUD demo lokal
├── android/                        # project Kotlin + Jetpack Compose
│   ├── README.md
│   └── app/src/main/java/id/cerdasku/
│       ├── MainActivity.kt
│       └── data/SupabaseRest.kt
├── supabase/
│   ├── schema.sql                  # tabel, RLS, auth trigger, RPC grading aman
│   └── seed.sql                    # topik, trik, soal, lencana contoh
├── ai-agents/
│   ├── agents.py                   # FastAPI + spesialis AI + RAG lokal sederhana
│   ├── requirements.txt
│   └── .env.example
└── knowledge-base/knowledge-base.md # konten demo dan kebijakan kurasi
```

## Coba sekarang

- Buka `cerdasku-ai-mvp/cerdasku-ai/demo/index.html` untuk menjelajahi pengalaman siswa.
- Buka `cerdasku-ai-mvp/cerdasku-ai/admin-dashboard/index.html` untuk melihat dashboard admin.
- Mode tamu dapat dicoba tanpa akun. Web menyimpan progres tamu di browser; Android menyimpannya hanya selama sesi. Masuk ke akun opsional untuk menyelaraskan progres contoh web/Android; impor tamu harus dipilih secara eksplisit. Detailnya ada di `cerdasku-ai-mvp/cerdasku-ai/demo/README.md` dan `cerdasku-ai-mvp/cerdasku-ai/android/README.md`.

### Tes demo siswa

```bash
cd cerdasku-ai-mvp/cerdasku-ai/demo
npm ci
npm test
```

Tes memerlukan Node.js 18+. Tes web mencakup progres, sinkronisasi dengan server simulasi, perbandingan dan callback TTS simulasi. CI membangun Android dan menjalankan unit test, tetapi bukan uji suara pada perangkat. Kebijakan RLS proyek juga diuji terpisah dalam transaksi yang dibatalkan; login email end-to-end masih perlu diuji.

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
```bash
cd ai-agents
python -m venv .venv
# aktifkan virtual environment, lalu:
pip install -r requirements.txt
cp .env.example .env             # Windows: salin file secara manual
# masukkan OPENAI_API_KEY di .env; jangan commit .env
uvicorn agents:app --reload --host 0.0.0.0 --port 8000
```

Cek `/health` dan dokumentasi API lokal di `/docs`. Endpoint meliputi `/api/ask`, `/api/quiz`, `/api/evaluate`, dan `/api/literacy`. Tanpa API key, endpoint menggunakan fallback teks lokal, bukan AI.

### 4) GitHub
```bash
git init
git add .
git commit -m "CerdasKu AI MVP prototype"
git branch -M main
git remote add origin https://github.com/USERNAME/cerdasku-ai.git
git push -u origin main
```

## Rancangan multi-agent

1. **Orchestrator** memilih spesialis berdasarkan kebutuhan.
2. **Tutor** mengajar konsep; **Trick** menjelaskan strategi dan batas berlakunya.
3. **Quiz Generator** menyusun draf soal; **Evaluator** memberi umpan balik dan jadwal review.
4. **Motivator** mendukung kebiasaan belajar; **Literacy Curator** merangkum bacaan; **Reporter** direncanakan untuk laporan guru/orang tua.
5. Agen mengambil referensi dari knowledge base. Prototype Python menggunakan pencarian kata kunci; produksi sebaiknya memakai retrieval teruji/pgvector, metadata kurikulum, kutipan sumber, moderasi, dan evaluasi manusia.

**Penting:** API prototype belum memverifikasi JWT dan belum diberi rate limit. Jangan dibuka untuk pengguna sungguhan sebelum autentikasi Supabase, pembatasan biaya, moderasi, HTTPS, kebijakan privasi, perlindungan data siswa, dan review guru diterapkan. Kunci LLM hanya disimpan di backend; jangan taruh di APK atau web.

## Tentang pengetahuan dan hak cipta

Tidak aman maupun realistis untuk “menanamkan seluruh internet” tanpa seleksi: konten dapat berhak cipta, tidak akurat, usang, atau tidak sesuai usia/kurikulum. Knowledge base saat ini berisi contoh ringkas. Untuk produksi, gunakan kurikulum resmi yang relevan, materi berlisensi terbuka, atau konten buatan tim; catat URL, lisensi, jenjang, tanggal tinjau, dan reviewer. Tampilkan sumber dan tandai jawaban AI yang belum tervalidasi.

## Tahapan produk

| Tahap | Fokus |
|---|---|
| MVP | Autentikasi, onboarding siswa, materi, latihan dasar, dashboard admin terhubung |
| Adaptif | Analisis kesalahan, jalur latihan personal, spaced repetition, aksesibilitas |
| AI terkontrol | Tutor dan generator soal dengan RAG, review manusia, moderasi dan metrik kualitas |
| Skala | Mode persiapan SNBT/ujian, panel guru/orang tua, offline-first, evaluasi hasil belajar |

**Prinsip desain:** 1 layar = 1 tujuan; sesi pendek; akses audio dan teks; jawaban salah memicu bantuan yang baik; istirahat dan progres personal dihargai. Prestasi tumbuh dari latihan yang tepat, umpan balik yang jelas, dan dukungan manusia.

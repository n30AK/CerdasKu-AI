# CerdasKu AI — API Nara dan spesialis

API ini **prototipe**, bukan layanan yang siap dipakai siswa sungguhan. Default tanpa konfigurasi menolak permintaan `/api/*`; tidak ada kunci model dalam repositori. Web tetap dapat memakai respons contoh lokal tanpa API. Android saat ini hanya memakai respons lokal.

## Jalankan untuk pengembangan lokal

```bash
cd cerdasku-ai-mvp/cerdasku-ai/ai-agents   # dari root repository
python -m venv .venv
# macOS/Linux: source .venv/bin/activate; Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                        # Windows: salin manual
# Atur SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, dan OPENAI_API_KEY di .env.
# Pakai proyek Supabase yang sama dengan demo/supabase-config.js.
uvicorn agents:app --host 127.0.0.1 --port 8000
```

Buka `http://localhost:8000/demo/` (frontend dan API satu origin), masuk akun, buka **Tutor**, lalu setujui sakelar **AI daring**. Pengaturan domain/SMTP Supabase diperlukan untuk pendaftaran dan verifikasi email yang andal. `GET /health` hanya melaporkan apakah variabel konfigurasi ada dan valid secara bentuk, **bukan** bukti koneksi Auth/model berhasil. Tanpa model yang bisa dipakai, web kembali ke jawaban lokal dan memberi label yang benar. Kunci model hanya di backend; jangan pernah menaruhnya di web, APK, URL, log, atau git.

Verifikasi server menerima **hosted Supabase HTTPS** dan kunci `sb_publishable_…` saja. JWT dikirim melalui header `Authorization` ke endpoint same-origin; backend memeriksanya melalui endpoint Auth proyek yang dikonfigurasi dan menggunakan ID dari hasil Auth, bukan dari body. Jika Auth tidak dapat dihubungi, permintaan gagal tertutup. `NARA_ALLOWED_ORIGINS` adalah daftar origin browser eksak; ganti dengan origin HTTPS Anda pada deployment (jangan pakai `*`). Tidak ada CORS lintas origin yang diaktifkan; siapkan reverse proxy satu origin bila frontend dilayani terpisah.

## Perilaku dan batasan agen

- `POST /api/tutor`: router kata kunci memilih maksimal dua spesialis **riset, literasi, progres, atau trik**, lalu Nara merangkai hasil melalui satu panggilan tutor. Jadi satu permintaan bisa melakukan hingga tiga panggilan model. Output mencantumkan agen yang benar-benar menjawab dan judul potongan lokal draf yang disertakan; bukan bukti bahwa jawaban benar.
- Riset memakai **hanya basis pengetahuan lokal** yang masih draf; tidak ada pencarian internet langsung. Literasi menilai klaim/bukti dari teks yang diberikan, bukan memverifikasi fakta secara otomatis. Progres memakai jumlah percobaan/benar yang dilaporkan klien; ini bukan nilai resmi, diagnosis, ukuran penguasaan, atau prediksi prestasi.
- Preferensi format dapat dipilih/diubah, dan ungkapan pilihan eksplisit dapat dikenali secara sederhana. Model tidak dilatih ulang dari percakapan. Riwayat yang dikirim maksimal delapan pesan; model tutor saat ini menerima hingga enam pesan sebelumnya. Soal aktif digunakan hanya bila pertanyaan secara eksplisit merujuk soal tersebut.
- Endpoint lama `/api/ask`, `/api/quiz`, `/api/evaluate`, dan `/api/literacy` juga dilindungi gerbang yang sama. Generator soal adalah draf yang perlu review guru. `model_used: false` berarti fallback, bukan AI generatif.

Pengguna secara eksplisit mengaktifkan AI daring setiap sesi. Browser mengirim pertanyaan, riwayat terbatas, preferensi format, soal aktif, dan hitungan latihan ke backend; backend mengirim data yang relevan ke penyedia model. Tidak ada penyimpanan percakapan server dalam kode ini, tetapi penyedia, proxy, atau log infrastruktur dapat memiliki retensi tersendiri. Hapus lokal **tidak** menghapus salinan yang mungkin ada pada penyedia. Jangan kirim data pribadi, kata sandi, atau informasi sensitif; pahami kebijakan penyedia sebelum mengaktifkan. Suara perangkat mungkin juga memakai layanan daring tergantung mesin yang dipilih.

## Studio editorial opsional

`/studio/` dapat dicoba dalam simulasi lokal tanpa akun. Alur server memerlukan `STUDIO_DB_PATH`, Auth dan peran yang diberikan operator secara terpisah; default-nya mati. API Studio memverifikasi identitas dan role server, menyimpan versi/review serta mewajibkan editor, peninjau dan penerbit berbeda per item. `GET /published/materials` hanya menyajikan snapshot materi yang diputuskan penerbit; tidak menyajikan soal/kunci. Asisten AI Studio memanggil agen riset lokal lalu agen penyusun hanya setelah persetujuan editor dan tidak menyimpan/menerbitkan hasil. Diagram pengguna dan sertifikat tetap contoh. Lihat `../admin-dashboard/README.md` untuk langkah, batas, risiko, dan gerbang hukum. Tidak ada akses siswa/tenant nyata atau penerbitan sertifikat dalam Studio.

## Keamanan dasar dan pekerjaan sebelum rilis

Semua `/api/*` memerlukan sesi Auth; IP dan sesi diperiksa sebelum membaca body. Request dibatasi menjadi 32 KiB, 1.024 fragmen dan 10 detik pembacaan; permintaan model dibatasi enam per menit dan 60 per jam per pengguna, sedangkan operasi editorial non-model 30 per menit dan 300 per jam, dengan batas IP, maksimal 10 verifikasi Auth dan tiga request API bersamaan **per proses**. Respons API memakai `Cache-Control: private, no-store`. Server demo hanya menyajikan berkas runtime/media yang diizinkan, bukan tes, skrip build atau dotfile. CSP demo siswa adalah perlindungan parsial karena masih mengizinkan inline script; Studio memakai CSP tanpa inline script. Hosting produksi harus menerapkan kebijakan dan allowlist sendiri. Router membatasi panggilan model dan timeout; prompt tidak ditulis ke log aplikasi. Batas ini hilang saat restart, tidak dibagi antar-worker/instance, dan berada di belakang verifikasi Auth; reverse proxy bisa membuat semua pengguna berbagi satu bucket IP. Jangan percaya `X-Forwarded-For` tanpa proxy tepercaya. Ini **bukan** perlindungan produksi atau jaminan biaya.

Sebelum penggunaan publik: pasang gateway HTTPS dengan batas request/rate/concurrency/budget yang atomik dan terdistribusi, konfigurasi proxy tepercaya, audit dan uji penetrasi, pemantauan tanpa isi chat sensitif, moderasi, keamanan anak, persetujuan yang sesuai usia, kebijakan dan penghapusan data menyeluruh, serta review hukum/privasi. Uji Auth, RLS, pemisahan akun, suara, dan penyedia model end-to-end. Kualitas pengetahuan, tautan, kunci, dan jawaban harus ditinjau guru; AI dapat keliru. Jangan mengekspos server pengembangan atau menganggap konfigurasi ini siap produksi.

## Tes

```bash
python -m unittest discover -s tests -v
```

Tes memakai server Auth dan provider model simulasi, termasuk verifikasi gerbang sebelum body, batas ukuran/fragmen/waktu/concurrency/rate, header/allowlist, routing, dan perlindungan konteks. Ini bukan pengujian login Supabase atau generasi model langsung. Lihat `../knowledge-base/knowledge-base.md` untuk prinsip kurasi dan metadata sumber.

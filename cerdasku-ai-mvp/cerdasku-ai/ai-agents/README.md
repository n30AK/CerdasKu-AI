# CerdasKu AI — Multi-Agent API

Prototype backend untuk Tutor, Trik Cepat, Generator Quiz, Evaluator, Motivator, dan peringkas Literasi. **Kunci LLM wajib berada di backend, jangan pernah ditaruh di APK, browser, atau repository.**

## Jalankan lokal

```bash
cd ai-agents
python -m venv .venv
# macOS/Linux: source .venv/bin/activate
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env   # Windows: salin manual
# isi OPENAI_API_KEY di .env (jangan commit .env)
uvicorn agents:app --reload --host 0.0.0.0 --port 8000
```

Cek `GET /health`. Swagger lokal tersedia di `/docs`.

## Endpoint MVP

- `POST /api/ask` — `mode`: `auto`, `tutor`, `trick`, atau `motivation`.
- `POST /api/quiz` — minta paket soal pilihan ganda yang dapat ditinjau guru.
- `POST /api/evaluate` — umpan balik jawaban + jadwal pengulangan.
- `POST /api/literacy` — ringkasan bacaan yang diberikan pengguna.

Jika API key belum diatur, API mengembalikan jawaban fallback berbasis cuplikan lokal agar UI tetap bisa diuji. Fallback **bukan** model AI.

## Desain agent

`Orchestrator` memilih spesialis berdasarkan tujuan; setiap spesialis menerima potongan pengetahuan relevan (RAG sederhana berbasis kata kunci) dan konteks minimum. Tahap berikutnya: embedding per materi, `pgvector`, filter per kelas/kurikulum, evaluasi otomatis, dan penyimpanan log yang mematuhi kebijakan privasi.

## Sebelum rilis publik (wajib)

Prototype ini sengaja belum mengautentikasi API. Sebelum dipakai siswa sungguhan:
1. Verifikasi JWT Supabase di setiap endpoint dan ambil `student_id` dari JWT, bukan dari body request.
2. Batasi request, ukuran teks, biaya/token, dan concurrency; tambah observabilitas tanpa merekam isi chat sensitif.
3. Terapkan moderasi, pelaporan konten, batas usia, penghapusan data, dan review guru.
4. Validasi soal & kunci jawaban oleh manusia; hasil generatif tidak otomatis dianggap benar.
5. Atur CORS hanya ke domain aplikasi dan gunakan HTTPS.
6. Untuk penggunaan di Indonesia, lakukan review privasi dan kepatuhan hukum sebelum mengumpulkan data anak/siswa.

### Sumber pengetahuan
Jangan menyalin “seluruh internet” secara otomatis. Gunakan kurikulum resmi, materi berlisensi terbuka, atau konten yang dibuat tim; simpan sumber, tanggal, lisensi, jenjang, dan reviewer pada setiap potongan. Lihat `../knowledge-base/knowledge-base.md`.

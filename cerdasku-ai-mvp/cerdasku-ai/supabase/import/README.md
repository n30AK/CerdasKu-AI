# Impor bank soal dan materi dari katalog bawaan

Folder ini berisi SQL hasil bangkitan dari `content/exam-bank.json` ke dua tabel: `public.questions`
dan `public.materials`. Berkasnya **belum diterapkan** ke proyek mana pun dan sengaja masih kosong
isinya: belum ada satu pun soal atau materi yang berstatus `verified`.

## Kenapa masih kosong

Dari 627 soal contoh:

- **452** memakai label mapel yang tidak punya padanan jujur di 8 baris `public.subjects`
  (Astronomi, Informatika, Kebumian, Ekonomi, Penalaran, PPKn, Sosiologi, dan seterusnya);
- **175** sisanya bertema mapel yang ada, tetapi **semuanya masih `source.review = "draft"`**.

Importer menolak keduanya secara sengaja. Mencocokkan "Astronomi" ke "Fisika" atau mengimpor draf
sebagai soal resmi berarti mengarang klaim yang belum dibuktikan siapa pun.

Dari 153 materi contoh, semuanya juga ditolak karena alasan yang sama: 22 label mapel, sebagian
besar tidak punya padanan di `public.subjects`, dan **tidak satu pun** `source.review = "verified"`.
Materi tidak punya pemetaan tebakan sendiri — label yang tidak ada di `SUBJECT_MAP` membuat build
**gagal**, bukan dilewati diam-diam.

## Bagaimana materi dipetakan

`public.materials` hanya butuh `topic_id`, jadi tidak ada kolom `subject_id` yang bisa salah tempat
seperti pada soal. Setiap materi mendapat topik **sendiri** dengan kunci `mapel::judul materi`.
Akibatnya:

- materi dan soal yang kebetulan berjudul sama akan **berbagi satu topik** (tes mengunci perilaku ini);
- `content` materi = `summary` + daftar `theory`, digabung dengan baris kosong;
- `reading_time`, `source_url` dan `created_by` sengaja **null** — katalog tidak memuat waktu baca,
  dan importer tidak mengaku-aku penulisnya.

## Kenapa `subjects` saja tidak cukup

`public.questions.topic_id` menunjuk ke `public.topics(id)`, **bukan** ke `subjects`. Jadi satu
soal butuh baris topik (subject_id + nama) sebelum bisa disimpan. SQL di sini membuat topik yang
belum ada lebih dulu, dengan uuid deterministik dari pasangan `mapel::topik`, sehingga menjalankan
berkas dua kali tidak menggandakan topik.

Kesalahan ini sempat terjadi: versi pertama importer menaruh `subject_id` di kolom `topic_id` dan
gagal dengan `questions_topic_id_fkey`. Yang menemukannya adalah tes yang benar-benar menerapkan
SQL ke skema asli di PGlite, bukan pembacaan kode.

## Alur kerja

```bash
# ringkasan saja: berapa soal DAN materi yang bisa diimpor, beserta alasannya
node supabase/scripts/build_question_import.cjs

# tulis ulang berkas SQL
node supabase/scripts/build_question_import.cjs --write

# gagal jika berkas SQL tertinggal dari katalog
# (dijalankan di CI sebagai langkah "Generated import SQL matches the catalogue")
node supabase/scripts/build_question_import.cjs --check
```

Setelah ada guru yang benar-benar memeriksa soal:

1. ubah `source.review` menjadi `"verified"` dan isi `reviewer` serta `reviewedAt` pada
   `content/exam-bank.json` (lewat alur review di `demo/scripts/catalog-review.cjs`);
2. tambahkan label mapel baru ke `public.subjects` bila memang perlu, lalu perbarui `SUBJECT_MAP`
   di importer — pemetaan yang tidak ada akan **menggagalkan build**, tidak menebak;
3. jalankan `--write`, periksa diff-nya, lalu terapkan secara sadar:
   `psql "$CERDASKU_DB_URL" -f supabase/import/questions_from_catalog.sql`.

Impor bersifat aditif dan idempoten (`ON CONFLICT (id) DO NOTHING`), tidak pernah menghapus, dan
tidak menyentuh `attempts` atau data siswa. Menjalankan berkas dua kali tidak menggandakan soal,
materi, maupun topik — diuji dengan benar-benar mengeksekusi SQL ke skema asli di PGlite.

## Batas

- SQL ini tidak menetapkan `is_active`; nilai bawaan tabel (`true`) yang berlaku. Nonaktifkan soal
  yang salah lewat Studio/dashboard, bukan dengan mengedit berkas bangkitan.
- `questions.source` hanya boleh `manual`, `ai_generated`, atau `snbt`; importer memakai `manual`
  karena soal contoh tidak dihasilkan AI saat runtime dan bukan arsip SNBT.
- Pembahasan hanya diisi dari `general` bila ada. Jawaban benar tetap disimpan di database, dan
  hanya bisa dibaca lewat `get_question_for_student`/`submit_answer` — bukan oleh siswa.

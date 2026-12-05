# CerdasKu AI — Basis Pengetahuan Awal

> **Paket contoh untuk prototipe, bukan kumpulan seluruh internet dan bukan pengganti kurikulum resmi.** Materi di bawah ditulis ringkas sebagai konten demo. Sebelum diterbitkan, lengkapi metadata sumber, lisensi, kelas/kurikulum, tanggal tinjau, serta nama reviewer guru. Jangan mengimpor buku/soal berhak cipta tanpa izin.

## Prinsip kurasi untuk RAG

Setiap potongan yang masuk produksi sebaiknya memiliki metadata: `subject`, `topic`, `grade`, `curriculum_version`, `source_title`, `source_url`, `license`, `reviewer`, `reviewed_at`, `content_hash`, dan `status`. Prioritaskan dokumen kurikulum resmi, sumber domain publik/Creative Commons yang lisensinya mengizinkan, atau materi buatan tim. Tampilkan sumber kepada siswa ketika jawaban bersandar pada bacaan tertentu. Materi yang tidak diperiksa manusia harus ditandai sebagai draf.

### Matematika SMA — jumlah dan hasil kali akar
**Jenjang:** X–XI · **Topik:** Persamaan kuadrat · **Status:** draf konten demo

Untuk persamaan kuadrat `ax² + bx + c = 0`, jika akar-akarnya `x₁` dan `x₂`, maka `x₁ + x₂ = -b/a` dan `x₁x₂ = c/a`. Hubungan ini berguna untuk memeriksa faktorisasi dan menjawab pertanyaan tentang akar tanpa menghitung akar satu per satu. Contoh: pada `x² - 5x + 6 = 0`, jumlah akar 5 dan hasil kali 6; pasangan yang cocok ialah 2 dan 3.

**Cek pemahaman:** Pada `x² + 7x + 10 = 0`, berapa jumlah akar dan hasil kalinya? (Jawaban: -7 dan 10.)

### Matematika SMA — median data tunggal
**Jenjang:** X · **Topik:** Statistika · **Status:** draf konten demo

Urutkan data dari nilai terkecil ke terbesar. Untuk banyak data ganjil `n`, median berada pada posisi `(n+1)/2`. Untuk banyak data genap, median adalah rata-rata dua data tengah. Jangan mencari median dari data yang belum diurutkan.

**Contoh:** Data `8, 3, 7, 5, 7` diurutkan menjadi `3, 5, 7, 7, 8`, maka median 7.

### Matematika SMA — segitiga siku-siku dan trigonometri
**Jenjang:** X · **Topik:** Trigonometri · **Status:** draf konten demo

Pada segitiga siku-siku, `sin θ = sisi depan / sisi miring`, `cos θ = sisi samping / sisi miring`, dan `tan θ = sisi depan / sisi samping`. Buat sketsa dan tandai sudut yang dimaksud terlebih dahulu. Identitas ini berlaku untuk definisi segitiga siku-siku; soal sudut umum dapat memerlukan lingkaran satuan dan tanda kuadran.

**Jebakan umum:** Sisi depan dan samping berubah mengikuti sudut acuan; sisi miring selalu berhadapan dengan sudut siku-siku.

### Fisika SMA — gerak jatuh bebas
**Jenjang:** X · **Topik:** Kinematika · **Status:** draf konten demo

Jika hambatan udara diabaikan dan benda mulai dari keadaan diam, perpindahan vertikal memenuhi `h = ½gt²`. Maka `t = √(2h/g)`. Pastikan satuan konsisten (meter, m/s², sekon) dan baca apakah soal memakai `g = 9,8 m/s²` atau pembulatan `10 m/s²`.

**Contoh:** Untuk `h = 45 m` dan `g = 10 m/s²`, waktu jatuh `t = √(90/10) = √9 = 3 s`.

**Jebakan umum:** Rumus ini tidak tepat bila ada kecepatan awal vertikal yang tidak nol atau hambatan udara yang signifikan.

### Kimia SMA — jumlah zat (mol)
**Jenjang:** X · **Topik:** Stoikiometri · **Status:** draf konten demo

Jumlah zat `n = m/Mr`, dengan massa `m` dalam gram dan massa molar relatif `Mr` dalam `g/mol`. Untuk senyawa, hitung kontribusi setiap atom sesuai indeksnya. Contoh: `Mr(H₂O) = 2(1) + 16 = 18`; 36 gram air setara dengan 2 mol.

**Jebakan umum:** Jangan lupa mengalikan massa atom relatif dengan jumlah atom pada rumus kimia.

### Biologi SMA — persilangan monohibrid
**Jenjang:** XII · **Topik:** Genetika · **Status:** draf konten demo

Pada model dominansi penuh satu gen dengan alel `A` dominan terhadap `a`, persilangan `Aa × Aa` menghasilkan kemungkinan genotipe `AA`, `Aa`, `Aa`, `aa`. Rasio genotipe 1:2:1 dan rasio fenotipe 3:1 **hanya** berlaku dengan asumsi dominansi penuh, segregasi alel normal, dan tidak ada pengaruh lain yang mengubah hasil.

**Strategi:** Gambar kotak Punnett 2 × 2; tulis gamet dari tiap induk pada tepi tabel, lalu gabungkan satu alel dari masing-masing induk.

### Literasi — membaca kritis klaim dan bukti
**Jenjang:** X–XII · **Topik:** Literasi informasi · **Status:** draf konten demo

Ketika membaca artikel atau unggahan, pisahkan klaim, bukti, dan opini. Periksa siapa penulisnya, kapan diterbitkan, data apa yang mendukung, apakah sumber lain yang tepercaya mengonfirmasi, dan apakah judul sesuai isi. Korelasi tidak otomatis membuktikan sebab-akibat. Hindari membagikan informasi yang sumber dan konteksnya belum jelas.

**Latihan singkat:** Tandai satu kalimat yang dapat diuji sebagai fakta dan satu kalimat yang menyatakan pendapat. Tulis bukti apa yang dibutuhkan untuk memeriksa klaim tersebut.

### Strategi belajar — latihan terarah dan pengulangan
**Jenjang:** X–XII · **Topik:** Metakognisi · **Status:** draf konten demo

Setelah menjawab soal, catat jenis kesalahan: konsep, salah hitung, salah baca, atau kehabisan waktu. Tinjau kembali konsep yang salah, lalu kerjakan soal berbeda dengan prinsip yang sama. Pengulangan berjeda bisa membantu retensi; jadwal harus fleksibel, tidak menghukum siswa yang melewatkan satu hari. Gunakan jeda, tidur cukup, dan target realistis.

**Siklus 10 menit:** 1) pilih satu tujuan kecil; 2) coba beberapa soal tanpa melihat pembahasan; 3) periksa alasan; 4) catat satu kesalahan yang tidak ingin diulang; 5) jadwalkan tinjauan berikutnya.

## Daftar sumber yang perlu ditautkan saat produksi

Isi daftar ini melalui proses kurasi dan verifikasi oleh tim. Jangan membuat URL atau lisensi berdasarkan tebakan.

- Kurikulum dan capaian pembelajaran: tautan resmi yang berlaku untuk tahun ajaran dan jenjang terkait.
- Materi terbuka: catat URL dan lisensi persis, termasuk syarat atribusi atau ShareAlike.
- Soal buatan tim: identitas pembuat, tanggal, dan persetujuan untuk dipublikasikan.
- Media visual/audio: asal, lisensi, alt-text/transkrip, dan persetujuan penggunaan.

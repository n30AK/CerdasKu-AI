# Demo siswa — latihan lokal

Buka `index.html` di browser bersama `progress.js`, `exam-bank.js`, dan `catalog-ui.js` di folder yang sama. Tidak diperlukan server, akun, atau API key untuk mencoba demo. Soal dan penilaian adalah contoh lokal; ini **bukan** integrasi Supabase atau AI yang berjalan langsung.

## Bank UMPTN/PTN dan OSN

Menu **UMPTN** dan **OSN** menyediakan pencarian, filter mata pelajaran/tahun, serta penyelesaian teori dan trik cepat dengan batas berlakunya. OSN juga memiliki materi ringkas. Isi awal terdiri atas **9 soal contoh PTN, 12 soal contoh OSN, dan 10 materi OSN** yang dibuat untuk prototipe, bukan soal resmi dan belum ditinjau guru. Contoh OSN mencakup sembilan bidang sebagai latihan pengantar, bukan bank soal olimpiade yang lengkap. Arsip UMPTN/OSN resmi dari tahun-tahun terdahulu hingga terbaru **belum tersedia**; filter tahun akan menampilkan tahun yang benar-benar tersedia ketika arsip berizin ditambahkan.

### Menambahkan arsip atau materi

Sumber bersama ada di `../content/exam-bank.json`, yang dibaca Android sebagai aset dan digunakan untuk menghasilkan `exam-bank.js` agar demo web tetap dapat dibuka tanpa server. Setelah mengubah JSON, jalankan dari folder `demo/`:

```bash
npm run build:catalog
npm test
```

Untuk setiap soal, isi ID unik, koleksi (`ptn` atau `osn`), mata pelajaran, topik, soal, opsi, kunci, langkah `general`, langkah `quick`, dan `quickCondition`. Materi OSN memerlukan teori, strategi, dan batas berlakunya. Contoh orisinal menggunakan `source.kind: "original"` dengan `exam` dan `year` bernilai `null` agar tidak disalahartikan sebagai soal resmi.

Soal/materi arsip hanya boleh ditambahkan setelah izin penggunaan diperiksa. Untuk sumber `licensed`, catat nama ujian (`exam`), tahun bilangan bulat, nama dan URL HTTPS sumber, lisensi (`license`), bukti atau keterangan hak pakai (`rights`), serta status review (`draft` atau `verified`). Status `verified` juga memerlukan nama peninjau (`reviewer`) dan tanggal tinjauan (`reviewedAt`, format YYYY-MM-DD). Validasi otomatis memeriksa kelengkapan metadata, **bukan** keabsahan izin atau kebenaran pembahasan. Minta guru memeriksa soal, kunci, dan kedua metode sebelum publikasi. Jangan menyalin soal berhak cipta tanpa izin. Bangun ulang aplikasi Android setelah katalog berubah.

## Progres dan pengulangan

- Setiap jawaban benar atau salah dicatat di browser. Akurasi adalah persentase jawaban benar dari seluruh percobaan, bukan ukuran penguasaan materi.
- Setiap soal memberi 10 XP hanya saat pertama kali dijawab benar. Mengulang soal tidak menambah XP untuk soal yang sama.
- Jawaban yang belum tepat dijadwalkan untuk diulang keesokan hari; jawaban benar tiga hari kemudian. Tanggal mengikuti zona waktu perangkat. Soal yang jatuh tempo (termasuk yang terlewat) dapat dikerjakan dari beranda atau halaman progres.
- Grafik menampilkan jumlah jawaban selama tujuh hari terakhir. Hari aktif beruntun dihitung sampai hari ini atau kemarin; jeda belajar tidak menghapus progres.
- Data tersimpan di `localStorage` untuk browser dan origin yang sama, tidak disinkronkan antarperangkat. Jika penyimpanan diblokir, latihan tetap berfungsi selama halaman terbuka, tetapi progres tidak bertahan setelah halaman ditutup. Gunakan **Hapus progres demo** pada halaman progres untuk menghapus data latihan lokal.

Data demo versi sebelumnya menyimpan penanda jawaban benar, tetapi tidak menyimpan riwayat lengkap atau tanggal. Penanda tersebut diimpor agar XP yang diperoleh tetap ada; 240 XP awal dan statistik contoh lama tidak dihitung, dan tanggal yang tidak pernah disimpan tidak direka ulang.

## Tes

Tes memerlukan Node.js 18 atau lebih baru. Dependensi hanya diperlukan untuk menjalankan tes, bukan membuka demo.

```bash
cd cerdasku-ai-mvp/cerdasku-ai/demo  # dari root repository
npm ci
npm test
```

Tes mencakup katalog dan kunci contoh, perhitungan progres, zona waktu dan jadwal, migrasi data lama, penyimpanan yang diblokir, serta interaksi halaman menggunakan jsdom. Ini bukan pengujian browser/perangkat penuh atau pengujian Supabase. CI juga mencoba membangun APK debug Android, tetapi bukan pengujian pada perangkat. Untuk siswa sungguhan, grading dan progres harus dilakukan di backend tepercaya dengan autentikasi dan RLS yang diuji.

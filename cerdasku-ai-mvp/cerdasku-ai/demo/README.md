# Demo siswa — latihan lokal

Buka `index.html` di browser bersama `progress.js`, `exam-bank.js`, dan `catalog-ui.js` di folder yang sama. Tidak diperlukan server, akun, atau API key untuk mencoba demo. Soal dan penilaian adalah contoh lokal; ini **bukan** integrasi Supabase atau AI yang berjalan langsung.

## Bank kelas X–XII, UMPTN/PTN, dan OSN

Menu **Kelas X–XII**, **UMPTN**, dan **OSN** menyediakan pilihan jawaban, pemeriksaan, pencarian, filter, serta pembahasan teori dan trik cepat beserta batas berlakunya. Bank saat ini memiliki **465 soal contoh**: masing-masing 90 untuk kelas X, XI, dan XII; 93 untuk PTN; dan 102 untuk OSN, ditambah 10 materi OSN. Dari total tersebut, 384 merupakan variasi angka dari 64 konsep, 60 soal ditulis satu per satu, dan 21 contoh berasal dari katalog awal. Contoh mencakup beberapa mata pelajaran, bukan seluruh kurikulum; penempatan kelas dapat berbeda menurut sekolah. Soal OSN adalah latihan pengantar sampai menengah untuk sembilan bidang, bukan bank olimpiade lengkap.

Semua contoh saat ini **orisinal, masih draf, dan belum ditinjau guru**; bukan soal resmi. Arsip UMPTN/OSN resmi dari tahun-tahun terdahulu hingga terbaru **belum tersedia**. Filter tahun hanya menampilkan tahun arsip berizin yang benar-benar ditambahkan. Jawaban di bank hanya bertahan selama halaman terbuka, belum masuk XP/jadwal pengulangan, dan tidak dikirim ke Supabase.

Tombol **Trik soal ini** dan permintaan trik yang merujuk ke soal aktif memakai pembahasan dari soal tersebut. Tutor demo lokal tidak dapat menyelesaikan soal bebas; jika konteksnya tidak jelas, ia meminta pengguna memilih soal, bukan menebak pembahasan topik lain.

### Menambahkan arsip atau materi

Sumber bersama ada di `../content/exam-bank.json`, yang dibaca Android sebagai aset dan digunakan untuk menghasilkan `exam-bank.js` agar demo web tetap dapat dibuka tanpa server. Setelah mengubah JSON, jalankan dari folder `demo/`:

```bash
npm run build:catalog
npm test
```

Untuk setiap soal, isi ID unik, koleksi (`sma`, `ptn`, atau `osn`), mata pelajaran, topik, soal, opsi berbeda, kunci, langkah `general`, langkah `quick`, dan `quickCondition`. Soal `sma` juga memerlukan `grade` (`X`, `XI`, atau `XII`). Materi OSN memerlukan teori, strategi, dan batas berlakunya. Contoh orisinal menggunakan `source.kind: "original"` dengan `exam` dan `year` bernilai `null` agar tidak disalahartikan sebagai soal resmi.

Contoh bervariasi dibuat dari `scripts/expand-examples.cjs`; soal yang ditulis satu per satu ada di `scripts/curated-examples.cjs`. Ubah sumber contoh tersebut, bukan langsung baris hasilnya dalam JSON, lalu jalankan `npm run build:examples` dan `npm run build:catalog`. Regenerasi tidak menghapus soal non-generated atau arsip berizin. Status review manusia dipertahankan hanya jika seluruh isi soal tidak berubah; jika isi berubah, status kembali draf. `npm test` memeriksa kesesuaian hasil generator, validitas katalog, kunci numerik, dan kesesuaian file web.

Soal/materi arsip hanya boleh ditambahkan setelah izin penggunaan diperiksa. Untuk sumber `licensed`, catat nama ujian (`exam`), tahun bilangan bulat, nama dan URL HTTPS sumber, lisensi (`license`), bukti atau keterangan hak pakai (`rights`), serta status review (`draft` atau `verified`). Status `verified` juga memerlukan nama peninjau (`reviewer`) dan tanggal tinjauan (`reviewedAt`, format YYYY-MM-DD). Validasi otomatis memeriksa kelengkapan metadata, **bukan** keabsahan izin atau kebenaran pembahasan. Minta guru memeriksa soal, kunci, dan kedua metode sebelum publikasi. Jangan menyalin soal berhak cipta tanpa izin. Bangun ulang aplikasi Android setelah katalog berubah.

## Progres dan pengulangan

- Jawaban benar atau salah di menu **Latihan singkat** dicatat di browser. Akurasi adalah persentase jawaban benar dari seluruh percobaan, bukan ukuran penguasaan materi. Jawaban di tiga bank soal belum masuk statistik ini.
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

Tes mencakup konteks trik Fisika, validasi katalog dan kunci contoh, perhitungan progres, zona waktu dan jadwal, migrasi data lama, penyimpanan yang diblokir, serta interaksi halaman menggunakan jsdom. Tes ini sendiri bukan pengujian browser/perangkat penuh atau pengujian Supabase. CI menjalankan unit test Android dan membangun APK debug, tetapi bukan pengujian pada perangkat. Untuk siswa sungguhan, grading dan progres harus dilakukan di backend tepercaya dengan autentikasi dan RLS yang diuji.

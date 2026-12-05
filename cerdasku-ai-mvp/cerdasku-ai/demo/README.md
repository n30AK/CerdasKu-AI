# Demo siswa — latihan lokal

Buka `index.html` di browser bersama `progress.js`, `exam-bank.js`, `human-audio.js`, `catalog-ui.js`, `comparison-ui.js`, dan `comparison.css` di folder yang sama. Tidak diperlukan server, akun, atau API key untuk mencoba demo. Untuk rekaman bawaan yang nantinya ditambahkan, folder `../content/human-audio/` harus ikut tersedia pada lokasi relatif yang sama. Soal dan penilaian adalah contoh lokal; ini **bukan** integrasi Supabase atau AI yang berjalan langsung.

## Bank kelas X–XII, UMPTN/PTN, dan OSN

Menu **Kelas X–XII**, **UMPTN**, dan **OSN** menyediakan pilihan jawaban, pemeriksaan, pencarian, filter, serta pembahasan teori dan trik cepat beserta batas berlakunya. Bank saat ini memiliki **465 soal contoh**: masing-masing 90 untuk kelas X, XI, dan XII; 93 untuk PTN; dan 102 untuk OSN, ditambah 10 materi OSN. Dari total tersebut, 384 merupakan variasi angka dari 64 konsep, 60 soal ditulis satu per satu, dan 21 contoh berasal dari katalog awal. Contoh mencakup beberapa mata pelajaran, bukan seluruh kurikulum; penempatan kelas dapat berbeda menurut sekolah. Soal OSN adalah latihan pengantar sampai menengah untuk sembilan bidang, bukan bank olimpiade lengkap.

Semua contoh saat ini **orisinal, masih draf, dan belum ditinjau guru**; bukan soal resmi. Arsip UMPTN/OSN resmi dari tahun-tahun terdahulu hingga terbaru **belum tersedia**. Filter tahun hanya menampilkan tahun arsip berizin yang benar-benar ditambahkan. Percobaan soal bank masuk statistik, XP, dan jadwal pengulangan lokal di browser. Pilihan pada kartu hanya bertahan selama halaman terbuka; data tidak dikirim ke Supabase. Karena kunci masih draf, statistik dan XP juga perlu dipandang sebagai hasil latihan prototipe, bukan penilaian resmi.

Tombol **Trik soal ini** dan permintaan trik yang merujuk ke soal aktif memakai pembahasan dari soal tersebut. Tutor demo lokal tidak dapat menyelesaikan soal bebas; jika konteksnya tidak jelas, ia meminta pengguna memilih soal, bukan menebak pembahasan topik lain.

## Membandingkan cara dan mendengarkan rekaman

Buka pembahasan atau periksa jawaban: cara umum dan cepat tampil **berdampingan**, termasuk pada layar sempit. Tombol putar, jeda, kembali, dan lanjut menyorot langkah; panah dan lingkaran menandai hubungan yang ditulis untuk soal tersebut, diikuti keterangan **bagaimana**, **mengapa**, dan batas berlaku. Semua 465 soal contoh **dan 10 materi OSN** mempunyai pemetaan draf; 384 variasi soal menggunakan alasan sesuai 64 templat konsepnya. Soal singkat juga memiliki pemetaan sendiri. Pemetaan dan kebenarannya **belum ditinjau guru**. Soal atau materi baru tanpa pemetaan tetap tampil dua sisi dan menyebut hubungan khusus belum tersedia. Preferensi perangkat untuk mengurangi gerakan menonaktifkan pemutaran otomatis; langkah manual tetap tersedia.

**Belum ada rekaman suara manusia bawaan**: manifest saat ini kosong. Di bawah perbandingan, pengguna dapat memilih berkas rekaman manusia terpisah untuk cara umum dan cepat, memutar/menjeda, mengganti, atau menghapusnya. Web menerima berkas audio sampai 25 MB dalam format yang didukung browser; berkas tetap dalam memori halaman dan aplikasi tidak mengunggahnya. Di Android gunakan pemilih dokumen; aplikasi tidak mengunggah berkas, tetapi penyedia dokumen bisa memiliki sinkronisasi sendiri. Pilihan hilang setelah halaman/aplikasi ditutup atau konfigurasi Android berubah. Pemutar tidak dapat memastikan bahwa suara benar-benar manusia, intonasinya alami, isi sesuai soal, atau haknya sah. **Tidak ada fallback text-to-speech/suara AI.**

Web dan Android telah mendukung rekaman bawaan untuk soal/materi katalog dengan transkrip, kredit, dan penanda waktu yang ditulis manusia. Jika rekaman dan penanda tersedia, menekan putar mengikuti posisi audio; jeda mempertahankan sorotan, dan kontrol pencarian posisi pada web mengubah sorotan sesuai posisi. Menekan kontrol langkah manual menjeda rekaman; lanjutkan audio untuk mengikuti penandanya lagi. Berkas pilihan pengguna tidak memiliki penanda dan tetap manual. Jika durasi aktual berbeda lebih dari 1 detik atau 2% (mana yang lebih besar), sinkronisasi dimatikan dan audio tetap dapat diputar manual. Saat preferensi gerak dikurangi aktif, audio tetap bisa didengar tetapi langkah otomatis dimatikan. Sinkronisasi bersifat perkiraan waktu pemutar, bukan sinkronisasi per-frame, dan memerlukan uji pada rekaman dan perangkat sebenarnya. Agar tersedia untuk semua siswa, tim tetap perlu menyediakan rekaman narator manusia yang alami, transkrip, izin/lisensi, penanda yang cocok, dan review manusia.

### Menambahkan arsip atau materi

Sumber bersama ada di `../content/exam-bank.json`, yang dibaca Android sebagai aset dan digunakan untuk menghasilkan `exam-bank.js` agar demo web tetap dapat dibuka tanpa server. Setelah mengubah JSON, jalankan dari folder `demo/`:

```bash
npm run build:catalog
npm test
```

Untuk setiap soal, isi ID unik, koleksi (`sma`, `ptn`, atau `osn`), mata pelajaran, topik, soal, opsi berbeda, kunci, langkah `general`, langkah `quick`, dan `quickCondition`. Soal `sma` juga memerlukan `grade` (`X`, `XI`, atau `XII`). Materi OSN memerlukan teori, strategi, dan batas berlakunya. Contoh orisinal menggunakan `source.kind: "original"` dengan `exam` dan `year` bernilai `null` agar tidak disalahartikan sebagai soal resmi.

Contoh bervariasi dibuat dari `scripts/expand-examples.cjs`; soal yang ditulis satu per satu ada di `scripts/curated-examples.cjs`. Pemetaan alasan contoh tersebut ada di `scripts/comparison-explanations.cjs`. Ubah sumber contoh tersebut, bukan langsung baris hasilnya dalam JSON, lalu jalankan `npm run build:examples` dan `npm run build:catalog`. Regenerasi tidak menghapus soal non-generated atau arsip berizin. Status review manusia dipertahankan hanya jika seluruh isi soal tidak berubah; jika isi berubah, status kembali draf. `npm test` memeriksa kesesuaian hasil generator, validitas katalog, kunci numerik, dan kesesuaian file web.

Pemetaan `comparison` bersifat opsional untuk soal/materi baru; jangan mencocokkan langkah hanya berdasarkan nomor. Setiap hubungan berisi indeks **berbasis nol** pada array `general` (atau `theory` untuk materi) dan `quick`, serta teks `how` dan `why`. Tinjau ulang hubungan setiap kali soal, langkah, atau kondisi berubah; pengujian indeks tidak membuktikan hubungan itu benar. Item tanpa hubungan eksplisit tidak akan diberi pasangan secara otomatis.

Soal/materi arsip hanya boleh ditambahkan setelah izin penggunaan diperiksa. Untuk sumber `licensed`, catat nama ujian (`exam`), tahun bilangan bulat, nama dan URL HTTPS sumber, lisensi (`license`), bukti atau keterangan hak pakai (`rights`), serta status review (`draft` atau `verified`). Status `verified` juga memerlukan nama peninjau (`reviewer`) dan tanggal tinjauan (`reviewedAt`, format YYYY-MM-DD). Validasi otomatis memeriksa kelengkapan metadata, **bukan** keabsahan izin atau kebenaran pembahasan. Minta guru memeriksa soal, kunci, dan kedua metode sebelum publikasi. Jangan menyalin soal berhak cipta tanpa izin. Bangun ulang aplikasi Android setelah katalog berubah.

### Menyiapkan rekaman bawaan yang benar-benar ada

1. Minta narator manusia merekam penjelasan alami untuk ID soal/materi katalog yang tepat dan cara `general` atau `quick`. Periksa isi, kejelasan, transkrip, waktu, persetujuan narator, dan hak distribusi untuk web **dan** Android. Review rekaman tidak otomatis berarti isi akademiknya telah ditinjau guru. Jangan memasukkan suara sintetis atau mencantumkan review/izin yang tidak ada.
2. Simpan berkas berizin di `../content/human-audio/` (nama sederhana, tanpa subfolder; `mp3`, `wav`, `ogg`, `m4a`, `aac`, atau `flac`; maksimum 25 MB dan 30 menit per berkas). Browser/perangkat tetap harus mendukung codec sebenarnya. Pastikan folder `content/` tersedia di samping `demo/` saat deploy web; Android menyertakannya sebagai aset pada saat build.
3. Dapatkan sidik isi katalog dan berkas dari folder `demo/`:

   ```bash
   npm run audio:fingerprint -- ID-SOAL-ATAU-MATERI ../content/human-audio/NAMA-BERKAS.mp3
   ```

4. Tambahkan satu entri per kombinasi ID dan cara ke array `recordings` dalam `../content/human-audio.json`. Skema di bawah **ilustrasi dengan placeholder, bukan metadata/rekaman nyata**; ganti semua nilai menggunakan data dan persetujuan sebenarnya:

   ```json
   {
     "itemId": "ID-KATALOG", "side": "general", "voiceOrigin": "human",
     "file": "human-audio/NAMA-BERKAS.mp3", "durationMs": 15000,
     "narrator": "NAMA-NARATOR", "license": "LISENSI", "rights": "KETERANGAN-HAK-DISTRIBUSI",
     "review": { "status": "verified", "reviewer": "NAMA-PENINJAU", "reviewedAt": "YYYY-MM-DD" },
     "transcript": "TRANSKRIP-REKAMAN-SEBENARNYA",
     "contentHash": "HASIL-CONTENT-HASH", "sha256": "HASIL-SHA256-BERKAS",
     "cues": [
       { "atMs": 0, "stage": "intro" },
       { "atMs": 1500, "stage": "general", "index": 0 },
       { "atMs": 5000, "stage": "link", "index": 0 },
       { "atMs": 12000, "stage": "condition" }
     ]
   }
   ```

   Penanda `atMs` memakai milidetik dari awal audio, harus dimulai di 0 dan meningkat sebelum durasi berakhir. `general`, `quick`, dan `link` memakai `index` berbasis nol sesuai langkah atau hubungan yang memang ada pada item; `intro` dan `condition` tidak memakai indeks. `cues: []` diizinkan untuk mendengarkan secara manual tanpa sinkronisasi. Durasi dan penanda harus diukur dan dicocokkan manusia dengan rekaman, bukan diambil dari contoh. Paket bawaan saat ini mendukung ID di katalog bersama; soal latihan singkat yang terpisah tetap dapat memakai berkas pilihan pengguna.
5. Jalankan `npm run build:audio` lalu `npm test`, dan bangun ulang APK. Pemeriksaan memerlukan metadata asal manusia, transkrip, reviewer/tanggal, lisensi/hak, hash berkas, hash isi soal/materi, serta penanda yang valid. Jika isi soal, kunci, langkah, kondisi, atau hubungan berubah, hash tidak lagi cocok: minta manusia meninjau dan menyesuaikan rekaman/penanda sebelum memperbaruinya. Pemeriksaan hash/metadata **tidak membuktikan** izin, kebenaran isi, kealamian suara, ataupun ketepatan penanda; dengarkan dan uji rekaman asli di browser dan perangkat Android sebelum publikasi.

## Progres dan pengulangan

- Jawaban benar atau salah di **Latihan singkat** dan ketiga bank soal dicatat di browser. Akurasi total adalah persentase jawaban benar dari seluruh percobaan, bukan ukuran penguasaan materi; rincian per soal di grafik khusus empat soal latihan singkat. Pilihan jawaban itu sendiri tidak disimpan dalam riwayat.
- Setiap soal memberi 10 XP hanya saat pertama kali dijawab benar. Mengulang soal tidak menambah XP untuk soal yang sama.
- Jawaban yang belum tepat dijadwalkan untuk diulang keesokan hari; jawaban benar tiga hari kemudian. Tanggal mengikuti zona waktu perangkat. Soal yang jatuh tempo (termasuk yang terlewat) dapat dikerjakan dari beranda atau halaman progres; sesi pengulangan dapat mencampurkan soal singkat dan soal bank dengan konteks masing-masing.
- Grafik menampilkan jumlah jawaban selama tujuh hari terakhir. Hari aktif beruntun dihitung sampai hari ini atau kemarin; jeda belajar tidak menghapus progres.
- Data tersimpan di `localStorage` untuk browser dan origin yang sama, tidak disinkronkan antarperangkat. Jika penyimpanan diblokir, latihan tetap berfungsi selama halaman terbuka, tetapi progres tidak bertahan setelah halaman ditutup. Gunakan **Hapus progres demo** pada halaman progres untuk menghapus data latihan lokal.

Data demo versi sebelumnya menyimpan penanda jawaban benar, tetapi tidak menyimpan riwayat lengkap atau tanggal. Penanda tersebut diimpor hanya untuk soal latihan singkat lama agar XP yang diperoleh tetap ada; indeks lama tidak dipetakan ke soal bank. 240 XP awal dan statistik contoh lama tidak dihitung, dan tanggal yang tidak pernah disimpan tidak direka ulang. Riwayat/XP diidentifikasi berdasarkan ID soal; jika isi sebuah ID berubah secara substantif, peninjau perlu mempertimbangkan dampaknya terhadap progres lama.

## Tes

Tes memerlukan Node.js 18 atau lebih baru. Dependensi hanya diperlukan untuk menjalankan tes, bukan membuka demo.

```bash
cd cerdasku-ai-mvp/cerdasku-ai/demo  # dari root repository
npm ci
npm test
```

Tes mencakup konteks trik Fisika, validasi hubungan langkah pada soal dan materi, kontrol animasi, pilihan berkas audio, validasi manifest/hash/penanda dan simulasi posisi pemutar, validasi katalog dan kunci contoh, progres/pengulangan lintas soal singkat dan bank, migrasi, penyimpanan yang diblokir, serta interaksi halaman menggunakan jsdom. Fixture tes adalah data fiktif atau audio diam, **bukan rekaman manusia**. Tes ini sendiri bukan pengujian browser/perangkat penuh atau pengujian Supabase. CI menjalankan unit test Android, membangun APK debug, dan memeriksa aset tidak terkompresi, tetapi bukan pengujian pada perangkat. Untuk siswa sungguhan, grading dan progres harus dilakukan di backend tepercaya dengan autentikasi dan RLS yang diuji.

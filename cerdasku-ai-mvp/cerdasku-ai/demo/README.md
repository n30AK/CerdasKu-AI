# Demo siswa — latihan dan akun opsional

Buka `index.html` bersama aset dan skrip di folder ini untuk mencoba mode tamu. Untuk akun, sajikan aplikasi melalui HTTPS (localhost untuk pengembangan), dengan `supabase-config.js` dan `account-sync.js` ikut tersedia. Kunci publishable di konfigurasi memang publik; jangan pernah menggunakan service-role key di browser. Nara default memakai respons contoh lokal; AI generatif web hanya tersedia bila backend, akun dan model dikonfigurasi serta pengguna menyetujuinya.

## Tampilan dan panduan awal

Beranda dan navigasi menggunakan identitas CerdasKu sendiri: header hangat, daftar latihan dengan ilustrasi geometris, indikator akurasi per soal contoh, kartu jalur, serta ringkasan progres nyata. Susunan kartu, filter, dan indikator terinspirasi pola UX umum; kode, logo, gambar, font, dan aset Justinmind/TrackTV tidak disalin. `assets/jelajah-belajar.jpg` adalah ilustrasi orisinal yang dibuat dengan AI untuk proyek ini; salinannya digunakan sebagai resource Android. Jika diganti, perbarui kedua berkas dan pastikan hak penggunaan aset pengganti.

Panduan tiga langkah dapat ditutup dan dibuka lagi lewat tombol **Panduan** di header. Penutupan disimpan dengan kunci `cerdasku-guide-dismissed-v1` di browser dan terpisah dari progres latihan; bila penyimpanan diblokir, pilihan hanya bertahan selama halaman terbuka. Pada layar kecil, menu **Lainnya** memuat UMPTN, OSN, Trik, Baca, Progres, dan Akun. Panduan tidak memerlukan atau membuat akun.

## Nara: lihat, dengarkan, coba ingat

Ilustrasi burung hantu `assets/nara-tutor.jpg` dibuat dengan AI untuk proyek ini dan juga disertakan pada Android. Buka **Tutor** di web atau ikon Nara di Android. Pilih **Campuran**, **Langkah kecil**, **Analogi & visual**, atau **Coba ingat**; untuk soal aktif, respons lokal berubah sesuai pilihan. Permintaan eksplisit seperti “Saya mau analogi” dapat mengubah pilihan bila penyesuaian otomatis aktif. Deteksi ini sederhana, tidak mengenali semua kalimat, dan dapat dimatikan. Pilihan bukan diagnosis, tipe otak atau kemampuan tetap. Mode lokal tidak memahami seluruh percakapan dan tidak dapat menyelesaikan soal bebas. Model tidak dilatih ulang dari percakapan.

Riwayat maksimal 80 pesan, pilihan dan suara disimpan per profil di browser/origin ini, terpisah untuk tamu dan ID tiap akun; tidak disinkronkan ke Supabase atau Android. **Obrolan baru** membersihkan pesan tetapi mempertahankan pilihan; **Hapus percakapan & pilihan** menghapus record profil saat ini tanpa menghapus progres latihan. Bila penyimpanan diblokir/penuh atau penghapusan gagal, UI memperingatkan bahwa data lama mungkin masih ada. Ini penyimpanan lokal **tanpa enkripsi atau batas kerahasiaan terhadap pengguna lain di browser/origin yang sama**. Pada perangkat bersama hapus memori sebelum keluar; tab lain yang masih terbuka dapat menyimpan ulang salinan lama. Tidak ada janji penyimpanan permanen.

Sakelar suara default mati; pilih suara bahasa Indonesia yang tersedia, coba, dan hentikan kapan saja. Suara adalah text-to-speech sintetis dari browser/perangkat, bukan rekaman manusia; beberapa pilihan dapat mengirim teks ke layanan suara daring milik mesin. Pembacaan berhenti saat navigasi atau tab ditinggalkan. Suara nyata dan pelafalan rumus belum diuji pada perangkat di sandbox ini.

Web menyediakan sakelar **AI daring** yang default mati, meminta login dan persetujuan, serta nonaktif saat ganti akun. Jika diaktifkan, pertanyaan, sampai delapan pesan terakhir, format, soal aktif dan ringkasan jumlah latihan dikirim ke backend serta penyedia model. Hapus memori lokal tidak menghapus data yang mungkin disimpan penyedia/proxy. Layanan perlu dikonfigurasi terpisah dan belum diuji end-to-end dengan akun dan model nyata; lihat `../ai-agents/README.md`. Ketika layanan gagal, Nara kembali ke respons lokal dan menandainya. Android belum memakai AI daring.

Putaran **lihat → jelaskan → coba → ulangi berjeda** menggabungkan penjelasan, animasi perbandingan yang sudah tersedia, suara, latihan aktif, serta tautan video eksternal. Video iTuition Indo tentang [faktorisasi persamaan kuadrat](https://www.youtube.com/watch?v=Ji98TtKIJUQ), Tongsis Fisika tentang [gerak jatuh bebas](https://www.youtube.com/watch?v=jPAz051egM8), dan LPC Jepara tentang [persilangan monohibrid](https://www.youtube.com/watch?v=V5OxOK3yyjk) belum direview guru; ketersediaan/isi dapat berubah dan pembukaannya menuju YouTube. Video bukan bukti kebenaran seluruh isi.

Kedua belahan otak berinteraksi; mengelompokkan siswa sebagai “otak kiri” atau “otak kanan” bukan dasar pengajaran yang terbukti ([UCL Centre for Educational Neuroscience](https://educationalneuroscience.org.uk/wordpress/resources/neuromyth-or-neurofact/left-brain-versus-right-brain-thinkers/)). Bukti tidak mendukung pencocokan pengajaran ke label gaya belajar tetap ([Pashler dkk.](https://pubmed.ncbi.nlm.nih.gov/26162104/)). Latihan mengingat dan pengulangan berjeda memiliki dukungan lebih kuat ([Dunlosky dkk.](https://pubmed.ncbi.nlm.nih.gov/26173288/)); pendekatan ini membantu belajar, bukan jaminan ingatan permanen atau prestasi.

## Bank kelas X–XII, UMPTN/PTN, dan OSN

Menu **Kelas X–XII**, **UMPTN**, dan **OSN** menyediakan pilihan jawaban, pemeriksaan, pencarian, filter, serta pembahasan teori dan trik cepat beserta batas berlakunya. Bank saat ini memiliki **465 soal contoh**: masing-masing 90 untuk kelas X, XI, dan XII; 93 untuk PTN; dan 102 untuk OSN, ditambah 10 materi OSN. Dari total tersebut, 384 merupakan variasi angka dari 64 konsep, 60 soal ditulis satu per satu, dan 21 contoh berasal dari katalog awal. Contoh mencakup beberapa mata pelajaran, bukan seluruh kurikulum; penempatan kelas dapat berbeda menurut sekolah. Soal OSN adalah latihan pengantar sampai menengah untuk sembilan bidang, bukan bank olimpiade lengkap.

Semua contoh saat ini **orisinal, masih draf, dan belum ditinjau guru**; bukan soal resmi. Arsip UMPTN/OSN resmi dari tahun-tahun terdahulu hingga terbaru **belum tersedia**. Filter tahun hanya menampilkan tahun arsip berizin yang benar-benar ditambahkan. Percobaan masuk statistik, XP, dan jadwal pengulangan contoh. Pilihan pada kartu hanya bertahan selama halaman terbuka; progres tamu tetap lokal, sedangkan event progres akun dapat disinkronkan. Karena kunci masih draf, statistik dan XP juga perlu dipandang sebagai hasil latihan prototipe, bukan penilaian resmi.

Tombol **Trik soal ini** dan permintaan trik yang merujuk ke soal aktif memakai pembahasan dari soal tersebut. Tutor demo lokal tidak dapat menyelesaikan soal bebas; jika konteksnya tidak jelas, ia meminta pengguna memilih soal, bukan menebak pembahasan topik lain.

## Membandingkan cara dan mendengarkan TTS

Buka pembahasan atau periksa jawaban: cara umum dan cepat tetap **berdampingan**, termasuk di layar sempit. Di bawahnya ada teks hubungan **bagaimana** dan **mengapa**, batas berlaku, serta tombol **Dengarkan** untuk narasi text-to-speech (TTS) sintetis bahasa Indonesia. Tidak diperlukan rekaman manusia. TTS hanya memakai hubungan yang ditulis untuk soal/materi itu, bukan membuat penurunan otomatis. Jika hubungan tidak tersedia atau tidak valid, narasi asal trik dinonaktifkan dan teks menyatakan keterbatasannya.

Contoh `ptn-kuadrat` (`x² − 7x + 10 = 0`) dan enam variasi jumlah kuadrat akar memiliki penurunan rinci: pengembangan faktor, pencocokan koefisien untuk `a ≠ 0`, rumus jumlah/hasil kali, identitas kuadrat jumlah, substitusi dan jawaban. Soal singkat kuadrat juga menjelaskan asal pasangan faktor. Selain itu, 36 variasi untuk persamaan linear, barisan aritmetika, sistem linear, pengenceran, jatuh bebas, dan siklus modulo serta tiga materi OSN (modulo, gerak, dan genetika) kini memiliki derivasi bertahap dan naskah lisan. Hubungan yang belum diperluas tetap berlabel **ringkasan**, bukan derivasi mendalam. Seluruh konten, termasuk contoh rinci, masih **draf dan perlu review guru**.

Web memakai Web Speech API dan memilih suara bahasa Indonesia yang tersedia; Android memakai mesin `TextToSpeech` dan data bahasa Indonesia yang terpasang. Bila browser/mesin atau suara Indonesia tidak tersedia, status menjelaskannya dan teks tetap dapat dibaca. Pasang/aktifkan suara bahasa Indonesia di pengaturan perangkat/browser, lalu coba lagi (beberapa mesin perlu dimulai ulang). Pilihan suara, kualitas, cara baca simbol, ketersediaan offline, serta kemungkinan penggunaan layanan jaringan bergantung pada browser atau mesin TTS; aplikasi tidak mengirim teks ke layanan TTS miliknya sendiri. Naskah narasi untuk soal rinci menuliskan rumus dalam kata-kata; naskah ringkas dapat mengandung simbol yang dilafalkan berbeda oleh setiap mesin. Teks narasi tersedia di bagian **Teks narasi**.

Narasi diputar hanya setelah pengguna menekan tombol, dapat dijeda/dilanjutkan atau dihentikan, dan berhenti saat berpindah halaman atau aplikasi masuk latar belakang. Android tidak memiliki jeda TTS bawaan; melanjutkan akan mengulang bagian yang sedang dibacakan dari awal. Sorotan mengikuti callback awal setiap bagian ucapan, bukan tebakan durasi atau sinkronisasi per kata; jika callback tidak diberikan oleh mesin, gunakan kontrol langkah manual. Saat gerakan dikurangi, TTS tetap dapat diputar tetapi sorotan otomatis dinonaktifkan. Menekan langkah manual menghentikan TTS agar tidak bertabrakan. TTS dan animasi tidak berjalan bersamaan secara otomatis.

Kontrol rekaman tambahan telah dihapus dari tampilan web dan Android. Manifest dan validator lama masih ada untuk kompatibilitas pengembangan, tetapi tidak ditampilkan atau dipakai sebagai jalur pemutaran di layar ini; manifest saat ini kosong.

### Menambahkan arsip atau materi

Sumber bersama ada di `../content/exam-bank.json`, yang dibaca Android sebagai aset dan digunakan untuk menghasilkan `exam-bank.js` agar demo web tetap dapat dibuka tanpa server. Setelah mengubah JSON, jalankan dari folder `demo/`:

```bash
npm run build:catalog
npm test
```

Untuk setiap soal, isi ID unik, koleksi (`sma`, `ptn`, atau `osn`), mata pelajaran, topik, soal, opsi berbeda, kunci, langkah `general`, langkah `quick`, dan `quickCondition`. Soal `sma` juga memerlukan `grade` (`X`, `XI`, atau `XII`). Materi OSN memerlukan teori, strategi, dan batas berlakunya. Contoh orisinal menggunakan `source.kind: "original"` dengan `exam` dan `year` bernilai `null` agar tidak disalahartikan sebagai soal resmi.

Contoh bervariasi dibuat dari `scripts/expand-examples.cjs`; soal yang ditulis satu per satu ada di `scripts/curated-examples.cjs`. Pemetaan alasan contoh tersebut ada di `scripts/comparison-explanations.cjs` dan `scripts/detailed-explanations.cjs`. Ubah sumber contoh tersebut, bukan langsung baris hasilnya dalam JSON, lalu jalankan `npm run build:examples` dan `npm run build:catalog`. Regenerasi tidak menghapus soal non-generated atau arsip berizin. Status review manusia dipertahankan hanya jika seluruh isi soal tidak berubah; jika isi berubah, status kembali draf. `npm test` memeriksa kesesuaian hasil generator, validitas katalog, kunci numerik, dan kesesuaian file web.

Pemetaan `comparison` bersifat opsional untuk soal/materi baru; jangan mencocokkan langkah hanya berdasarkan nomor. Setiap hubungan berisi indeks **berbasis nol** pada `general` (atau `theory`) dan `quick`, serta teks `how` dan `why`. Untuk penurunan lengkap yang sudah ditulis, tambahkan beberapa hubungan dengan naskah `speech` masing-masing dan tandai `comparisonDepth: "detailed"`; `conditionSpeech` opsional dapat menjelaskan batas berlaku tanpa simbol yang sulit dibaca. Jika tanpa label, item dianggap ringkasan. Tinjau teks dan naskah suara bersama soal setiap kali berubah; validasi indeks tidak membuktikan kebenaran. Item tanpa hubungan eksplisit tidak diberi pasangan otomatis.

Soal/materi arsip hanya boleh ditambahkan setelah izin penggunaan diperiksa. Untuk sumber `licensed`, catat nama ujian (`exam`), tahun bilangan bulat, nama dan URL HTTPS sumber, lisensi (`license`), bukti atau keterangan hak pakai (`rights`), serta status review (`draft` atau `verified`). Status `verified` juga memerlukan nama peninjau (`reviewer`) dan tanggal tinjauan (`reviewedAt`, format YYYY-MM-DD). Validasi otomatis memeriksa kelengkapan metadata, **bukan** keabsahan izin atau kebenaran pembahasan. Minta guru memeriksa soal, kunci, dan kedua metode sebelum publikasi. Jangan menyalin soal berhak cipta tanpa izin. Bangun ulang aplikasi Android setelah katalog berubah.

## Progres dan pengulangan

- Jawaban benar atau salah di **Latihan singkat** dan ketiga bank soal dicatat di browser. Akurasi total adalah persentase jawaban benar dari seluruh percobaan, bukan ukuran penguasaan materi; rincian per soal di grafik khusus empat soal latihan singkat. Pilihan jawaban itu sendiri tidak disimpan dalam riwayat.
- Setiap soal memberi 10 XP hanya saat pertama kali dijawab benar. Mengulang soal tidak menambah XP untuk soal yang sama.
- Jawaban yang belum tepat dijadwalkan untuk diulang keesokan hari; jawaban benar tiga hari kemudian. Tanggal mengikuti zona waktu perangkat. Soal yang jatuh tempo (termasuk yang terlewat) dapat dikerjakan dari beranda atau halaman progres; sesi pengulangan dapat mencampurkan soal singkat dan soal bank dengan konteks masing-masing.
- Grafik menampilkan jumlah jawaban selama tujuh hari terakhir. Hari aktif beruntun dihitung sampai hari ini atau kemarin; jeda belajar tidak menghapus progres.
- Mode tamu memakai `localStorage` untuk browser dan origin yang sama; **Hapus progres tamu** hanya menghapus progres tamu. Jika penyimpanan diblokir atau penuh, progres tamu hanya di memori tab tetapi tetap ada saat masuk/keluar akun dalam tab itu; menutup tab menghilangkannya. Akun memakai riwayat event terpisah; lihat bagian di bawah.

Data demo versi sebelumnya menyimpan penanda jawaban benar, tetapi tidak menyimpan riwayat lengkap atau tanggal. Penanda tersebut diimpor hanya untuk soal latihan singkat lama agar XP yang diperoleh tetap ada; indeks lama tidak dipetakan ke soal bank. 240 XP awal dan statistik contoh lama tidak dihitung, dan tanggal yang tidak pernah disimpan tidak direka ulang. Riwayat/XP diidentifikasi berdasarkan ID soal; jika isi sebuah ID berubah secara substantif, peninjau perlu mempertimbangkan dampaknya terhadap progres lama.

## Akun dan sinkronisasi contoh

Masuk/daftar melalui **Akun** dengan email dan kata sandi Supabase. Akun opsional dan tidak otomatis mengambil progres tamu. Setelah sinkronisasi awal berhasil, tombol **Impor progres tamu** meminta persetujuan dan hanya dapat dipakai sekali per akun; data tamu asli tidak dihapus. Jika dua impor bersamaan terjadi pada perangkat berbeda, impor pertama yang diterima server menang dan data tamu lain tetap lokal. Keluar mengembalikan tampilan tamu; cache tiap akun tetap terpisah untuk masuk kembali.

Setiap jawaban akun memiliki UUID sendiri. Antrean disimpan per event, dikirim dalam batch idempoten dan digabung dengan event server, sehingga retry atau perangkat berbeda tidak menimpa total. Data yang dikirim: ID akun dan soal, benar/salah, tanggal lokal, waktu, serta ringkasan bila pengguna memilih impor; **bukan** opsi jawaban atau percakapan tutor. AI daring, bila disetujui secara terpisah, memiliki alur data tersendiri seperti dijelaskan di atas. Android dan web memakai format yang sama. Impor tamu Android hanya berupa hitungan tanpa tanggal karena tanggalnya tidak direkam. Penjadwalan web menggunakan tanggal perangkat dan waktu pencatatan; jam perangkat yang salah dapat memengaruhi urutan dan tanggal ulang.

Akses token dan refresh token web ada di `sessionStorage` sampai tab ditutup (atau hanya di memori bila penyimpanan diblokir), tidak dalam `localStorage`; keluar pada perangkat bersama. Data progres akun disimpan lokal per akun untuk antrean offline. Saat online aplikasi mencoba sinkronisasi setelah jawaban dan ketika jaringan kembali; tombol manual tersedia. Bila penyimpanan lokal gagal, jangan tutup halaman sebelum sinkronisasi berhasil. Keluar mencabut sesi perangkat ini saja, bukan semua perangkat. Jika keluar saat offline, penghapusan sesi lokal berhasil tetapi pencabutan token di server bisa gagal. Tidak ada tombol hapus data akun cloud pada prototipe; penghapusan akun/data memerlukan operator proyek dan harus menjadi fitur mandiri sebelum produksi.

Proyek yang terhubung saat ini memerlukan konfigurasi **URL situs dan SMTP** untuk verifikasi email yang layak dipakai umum: URL situs masih localhost dan SMTP khusus belum disiapkan. Klik verifikasi lalu kembali ke aplikasi untuk masuk bila email sampai. Uji pendaftaran, login dan pemulihan akun dengan akun nyata setelah konfigurasi. Sesi/skrip sisi browser masih rentan jika situs mengalami XSS; gunakan HTTPS, pengamanan aplikasi dan kebijakan privasi sebelum penggunaan siswa nyata.

Progres katalog ini dilaporkan klien dan dapat diubah; bukan nilai resmi, bukan `profiles.xp`, dan tidak menggantikan RPC penilaian server `submit_answer`. Jangan gunakan untuk seleksi atau pengukuran penguasaan. Lihat `../supabase/README.md` untuk RLS, retensi, dan batasan keamanan.

## Tes

Tes memerlukan Node.js 18 atau lebih baru. Dependensi hanya diperlukan untuk menjalankan tes, bukan membuka demo.

```bash
cd cerdasku-ai-mvp/cerdasku-ai/demo  # dari root repository
npm ci
npm test
```

Tes mencakup asal trik dan validasi naskah, callback TTS yang disimulasikan (termasuk jeda, suara tidak tersedia, dan navigasi), kontrol animasi, memori/identitas dan suara Nara, validasi katalog dan kunci, serta progres dan interaksi halaman menggunakan jsdom. Fixture tes adalah data fiktif atau audio diam, **bukan rekaman manusia**. Tes login dan sinkronisasi memakai server simulasi; tes ini sendiri bukan pengujian suara perangkat atau login Supabase end-to-end. CI menjalankan unit test Android, membangun APK debug, dan memeriksa aset tidak terkompresi, tetapi bukan pengujian pada perangkat. Untuk siswa sungguhan, grading dan progres harus dilakukan di backend tepercaya dengan autentikasi dan RLS yang diuji.

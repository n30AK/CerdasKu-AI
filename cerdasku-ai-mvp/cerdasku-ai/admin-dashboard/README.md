# Studio CerdasKu — prototipe editorial

**Hanya untuk demo internal dan akun/data uji. Belum siap digunakan untuk siswa sungguhan, organisasi berbeda, atau peluncuran publik.** Analitik siswa, penerbitan sertifikat dan pemrosesan pembayaran belum ada. Jangan masukkan data siswa, informasi pribadi, rahasia, atau materi yang izin pakainya belum jelas. Ini bukan pernyataan kepatuhan hukum.

## Coba tanpa akun: simulasi browser

Buka [Studio CerdasKu di GitHub Pages](https://n30ak.github.io/CerdasKu-AI/cerdasku-ai-mvp/cerdasku-ai/admin-dashboard/) untuk simulasi. Di Android versi ini pilih **Lainnya → Studio admin · simulasi**; tautannya membuka halaman yang sama di browser dan memerlukan internet. Pada web, pilih **Studio admin** di sidebar atau **Lainnya** di ponsel: versi statis/berkas membuka dashboard sebagai direktori saudara, sedangkan versi yang dilayani backend memakai `/studio/` pada origin yang sama. Atau jalankan API sesuai `../ai-agents/README.md` dan buka `http://localhost:8000/studio/`.

Tampilan awal adalah **simulasi**: contoh, peran, semua perubahan, riwayat dan audit contoh tersimpan di `localStorage` pada browser/origin itu saja. Jika penyimpanan gagal, perubahan hanya di memori tab dan ada peringatan. Reset mengganti contoh lokal; jika gagal menyimpan, data lama mungkin masih ada dan perlu dihapus melalui pengaturan data situs browser. Tidak ada perubahan ke server/Supabase dan tidak ada materi simulasi yang sampai ke siswa. GitHub Pages tidak menyediakan backend pilot; **Masuk server** di sana tidak mengaktifkan dashboard produksi.

Untuk mencoba satu siklus:

1. Pilih **Editor contoh**, buat draf, isi judul, isi, jenjang, nama sumber dan keterangan hak pakai, lalu simpan. Untuk soal, isi empat atau lima opsi berbeda, kunci dan pembahasan sebelum dikirim. Buka detail lalu **Kirim untuk review**.
2. Ganti ke **Peninjau contoh**, buka item di **Antrean review**. Baca detail, centang pemeriksaan, tulis catatan, lalu setujui atau minta revisi. Persetujuan **belum menerbitkan**.
3. Ganti ke **Penerbit contoh**, buka item yang disetujui, kemudian konfirmasi keputusan penerbitan. Penulis dan peninjau tidak boleh bertindak sebagai penerbit item tersebut. Ganti ke **Admin contoh** untuk melihat log simulasi.
4. Contoh memiliki satu tugas jatuh tempo. **Periksa jatuh tempo** membuat tugas yang belum ada; tidak mengirim notifikasi. Edit membuat revisi baru; persetujuan lama tidak berlaku untuk revisi baru.

Diagram pengguna dan distribusi jalur di **Analisis pengguna** adalah angka **fiktif**, termasuk saat mode server dipakai. Belum ada integrasi analitik siswa. Di **Asisten AI**, mode simulasi hanya membuat template statis yang jelas berlabel **bukan AI**.

## Pilot server opsional — terpisah dari Supabase database siswa

Mode server **mati secara default**. Jika dikonfigurasi, backend memverifikasi access token melalui Supabase Auth, memperoleh ID dari Auth, lalu memeriksa peran Studio pada database SQLite lokal. Form publik tidak dapat memilih atau menaikkan peran server. Tidak ada migrasi ke proyek Supabase yang terhubung dalam perubahan ini. Kode menggunakan satu workspace global, bukan tenant terisolasi, dan SQLite satu server, bukan database enterprise. Role guru/admin lama pada tabel Supabase **tidak** otomatis menjadi role Studio dan tetap memiliki akses global menurut RLS lama; itu sendiri perlu diperbaiki sebelum penggunaan dengan siswa nyata.

### Menyiapkan akun uji dan database privat

1. Gunakan proyek dan akun Supabase **khusus uji** dengan tiga orang/akun uji berbeda (editor, peninjau, penerbit). Pastikan identitas dan kewenangan setiap akun secara out-of-band. Jangan gunakan akun siswa. Login email dan penyedia model nyata belum diverifikasi end-to-end oleh tes simulasi.
2. Ikuti `../ai-agents/README.md`: siapkan virtual environment, salin `.env.example` ke `.env` yang tidak dikomit, dan isi `SUPABASE_URL` serta `SUPABASE_PUBLISHABLE_KEY` untuk proyek yang sama dengan `../demo/supabase-config.js`. Jangan pernah memasukkan service-role key atau kunci model ke browser/Git. `OPENAI_API_KEY` hanya opsional di server; tanpa model, permintaan AI gagal dengan jelas.
3. Buat direktori privat di luar folder yang dilayani web; tetapkan path absolut ke file baru pada `STUDIO_DB_PATH`. Misalnya dari `ai-agents/`:

   ```bash
   mkdir -p ../.cache/studio
   chmod 700 ../.cache/studio
   # Di .env, isi STUDIO_DB_PATH dengan path absolut ke ../.cache/studio/pilot.sqlite3
   # Pastikan hak akses direktori dan backup hanya untuk operator tepercaya.
   ```

   File database baru dibuat dengan mode `0600` pada sistem yang mendukungnya. File dan sidecar SQLite diabaikan Git; jangan mengandalkan `.gitignore` sebagai kontrol akses, enkripsi, backup, atau penghapusan.
4. Tetapkan `NARA_ALLOWED_ORIGINS` ke origin browser **yang sama persis** termasuk protokol dan port, tanpa wildcard. Gunakan HTTPS pada lingkungan yang terlindung. Untuk localhost, contoh origin tersedia di `.env.example`. Preview yang memakai hostname berbeda perlu dimasukkan secara eksplisit oleh operator. Jangan membuka development server ke internet publik.
5. Operator yang tepercaya memberikan peran menggunakan UUID yang benar-benar diperoleh dari panel Auth proyek uji, **bukan** dari input pengguna yang tidak diverifikasi. Variabel berikut adalah contoh yang harus diisi operator secara lokal; jangan mengirim kredensial melalui chat:

   ```bash
   # Dari ai-agents/, ganti path dan UUID dengan nilai terverifikasi setempat.
   .venv/bin/python studio.py --db /path/privat/pilot.sqlite3 grant --user "$UUID_EDITOR_UJI" --role editor
   .venv/bin/python studio.py --db /path/privat/pilot.sqlite3 grant --user "$UUID_PENINJAU_UJI" --role reviewer
   .venv/bin/python studio.py --db /path/privat/pilot.sqlite3 grant --user "$UUID_PENERBIT_UJI" --role publisher
   # Opsional: admin untuk melihat log, analyst untuk halaman diagram contoh.
   .venv/bin/python studio.py --db /path/privat/pilot.sqlite3 grant --user "$UUID_ADMIN_UJI" --role admin
   # Cabut izin, misalnya:
   .venv/bin/python studio.py --db /path/privat/pilot.sqlite3 revoke --user "$UUID_EDITOR_UJI" --role editor
   ```

   Path pada perintah harus sama dengan `STUDIO_DB_PATH`. Pemberian/pencabutan dicatat sebagai tindakan operator dalam database; tidak ada endpoint HTTP pemberian peran. Pastikan akun dinonaktifkan/dicabut juga pada Auth bila diperlukan.
6. Jalankan `uvicorn agents:app --host 127.0.0.1 --port 8000` secara lokal, buka `/studio/`, pilih **Masuk server**, lalu masuk dengan akun staf uji. Token hanya disimpan di memori tab dan dikirim ke API satu origin; tidak ada refresh token tersimpan. Sesi kedaluwarsa perlu login ulang. Keluar berusaha mencabut sesi Auth dan memberi tahu jika pencabutan gagal. Verifikasi daftar peran yang ditampilkan. `GET /studio-status` menyatakan konfigurasi tersedia secara bentuk saja, bukan bukti koneksi, kelayakan atau keamanan.

### Peran dan batasnya

| Peran | Pilot server | Tidak otomatis memperoleh |
|---|---|---|
| `editor` | buat/sunting draf, kirim review, jalankan pemeriksaan jatuh tempo, minta draf AI | persetujuan atau penerbitan |
| `reviewer` | lihat konten dan riwayat; minta revisi atau menyetujui dengan checklist dan catatan | hak review item yang pernah ditulis sendiri |
| `publisher` | putuskan penerbitan versi yang disetujui, tarik versi aktif dengan alasan, periksa jadwal | hak menerbitkan item yang pernah ditulis atau ditinjau sendiri |
| `admin` | baca konten, tugas dan maksimum 80 event audit; periksa jadwal | grant/revoke role lewat UI atau hak menerbitkan tanpa peran `publisher` |
| `analyst` | lihat rancangan diagram simulasi | konten, riwayat, data individual atau analitik siswa nyata |

Peran dapat dikombinasikan pada sebuah akun, tetapi aturan pemisahan di atas berlaku **per item** dan diperiksa ulang di transaksi server. Editor mana pun yang pernah menulis revisi suatu item tidak boleh meninjaunya atau menerbitkannya. Penerbit juga tidak boleh pernah menjadi peninjau item tersebut, termasuk saat meminta revisi. Pemeriksaan berbasis UUID tidak mencegah satu orang memakai beberapa akun: pemilik tetap harus memastikan independensi manusia sebenarnya.

### Versi, penerbitan dan jadwal

- Struktur draf divalidasi server. Pengiriman review mensyaratkan sumber dan keterangan hak pakai; sumber berlisensi memerlukan URL HTTPS. Checklist soal mensyaratkan 4–5 opsi berbeda, kunci yang cocok, dan pembahasan. Validasi hanya memeriksa format/kelengkapan, **bukan** kebenaran, kepemilikan, lisensi, keselamatan atau akurasi.
- Revisi dan keputusan disimpan, dengan *optimistic version check* untuk mencegah perubahan pada versi basi. UI menampilkan hingga 50 revisi dan 50 review terakhir; daftar memuat maksimum 500 item. Semua staf editorial di pilot dapat melihat seluruh item; belum ada pembatasan tim/sekolah. Audit SQLite lokal dapat diubah operator dan **bukan** log antiubah.
- Saat editor mengubah item terbit, snapshot versi lama tetap aktif sampai ditarik atau diganti oleh penerbit. **Materi** yang diterbitkan pada server pilot muncul pada menu **Baca → Materi dari Studio pilot** di web yang dilayani dari origin yang sama (maksimum 100 materi, ditampilkan sebagai teks). Penarikan menghapusnya dari feed; salinan/cache pihak lain tidak otomatis terhapus. **Soal dan kunci jawaban tidak disajikan oleh feed**; soal yang berstatus terbit belum terhubung ke siswa. Android dan katalog statis 627 soal/153 materi contoh belum menerima update dari Studio.
- Pada penerbitan dihitung tanggal review berikutnya dalam UTC dari interval 7–365 hari. Tombol **Periksa jatuh tempo** atau perintah berikut membuat tugas terbuka secara idempoten; tidak ada scheduler/notification otomatis yang berjalan secara bawaan:

  ```bash
  .venv/bin/python studio.py --db /path/privat/pilot.sqlite3 scan-due
  ```

  Operator dapat menjadwalkannya harian di lingkungan uji dan memantau kegagalannya. Jatuh tempo tidak otomatis menarik materi; penerbit harus menarik atau menerbitkan revisi yang sudah ditinjau. Pemberitahuan, SLA dan workflow eskalasi masih perlu dibuat.

### Asisten AI

Di mode server, editor menyetujui pengiriman topik dan cuplikan basis pengetahuan lokal yang masih draf ke penyedia AI yang dikonfigurasi. Agen riset lalu agen penyusun masing-masing dapat memanggil model; tidak ada pencarian web langsung. Keluaran hanya dikembalikan sebagai teks dan **tidak otomatis disimpan, disetujui, atau diterbitkan**. Editor dapat memindahkannya ke formulir draf dan harus melengkapi sumber/hak pakai. Untuk soal, opsi/kunci/pembahasan harus dipisahkan dan diperiksa. Model dapat salah atau mengarang; judul cuplikan bukan bukti sumber, izin atau kebenaran. Jangan kirim data siswa atau data pribadi. Evaluasi kontrak, retensi, lokasi pemrosesan, moderasi dan biaya penyedia sebelum pemakaian.

## Sertifikat digital

Keputusan produk: **CerdasKu sebagai penerbit internal, bukti penyelesaian nonformal**, bukan ijazah, akreditasi, sertifikat kompetensi resmi atau pengakuan kesetaraan. Halaman sertifikat adalah **CONTOH / BELUM DITERBITKAN**; dapat dicetak sebagai contoh, dengan nama fiktif saja. Tidak ada penerbitan, penyimpanan peserta, nomor, QR, verifikasi, pencabutan, tanda tangan atau penyimpanan bukti. Catatan progres contoh yang dilaporkan klien dapat diubah dan tidak boleh dipakai sebagai bukti kelulusan.

Sebelum penerbitan nyata, tetapkan program dan kriteria penyelesaian yang jelas, bukti yang dapat diperiksa, identitas peserta, hak pemrosesan data yang sesuai usia, pemeriksaan dan persetujuan manusia, serta pejabat penerbit berwenang. Implementasikan nomor unik, verifikasi yang mengungkap data minimal, koreksi/pencabutan, pencatatan, keamanan, retensi dan kanal sengketa; lakukan review hukum dan uji keamanan. QR atau link biasa bukan tanda tangan elektronik tersertifikasi. Jika nanti dibutuhkan tanda tangan elektronik tersertifikasi, tinjau ketentuan serta integrasi penyelenggara sertifikasi elektronik yang relevan. Status/izin/akreditasi lembaga yang mungkin dibentuk di masa depan harus dibuktikan, bukan diasumsikan.

## Pendanaan, hak cipta dan dampak sosial

Secara umum membiayai atau mengomersialkan layanan pendidikan dapat menjadi wajar untuk menghargai keahlian, tenaga, hak cipta, operasional dan menjaga layanan berkelanjutan; tetap bergantung pada izin, kontrak, perlindungan konsumen, pajak, peraturan dan penilaian hukum yang berlaku. Rekomendasi produk, **belum diaktifkan**:

- Pertahankan materi inti dapat diakses gratis; pertimbangkan premium opsional dengan harga transparan, beasiswa atau subsidi silang, tanpa mengunci akses dasar.
- Donasi sukarela dan transparan mengenai penggunaan dana, tanpa tekanan atau janji hasil; kaji kewajiban perizinan/pelaporan yang mungkin relevan.
- Lisensi sekolah dan sponsor yang transparan, tidak memengaruhi kurikulum/review; perjanjian dan kebijakan konflik kepentingan yang jelas.
- Jangan menjual data pribadi atau menggunakan iklan berbasis profil anak. Jika iklan kontekstual dipertimbangkan, lakukan asesmen risiko anak, moderasi iklan, transparansi, kebijakan vendor, persetujuan dan review hukum sebelum mengaktifkannya. Tidak ada jaringan iklan yang dipasang saat ini.
- Catat pencipta, lisensi, atribusi, batas komersial, izin modifikasi/distribusi, sumber, tanggal berakhir dan bukti izin; sepakati imbalan serta penggunaan dengan guru/kontributor. Nama sumber dan teks izin di form bukan bukti izin. Tinjau lisensi dependensi, font, ilustrasi/aset generatif dan persyaratan penyedia AI. Jangan menganggap semua materi pendidikan atau hasil AI bebas digunakan. Repositori ini belum menyatakan lisensi proyek di file `LICENSE`; pemilik perlu menetapkannya setelah meninjau hak seluruh kontribusi.

## Gerbang enterprise dan rujukan hukum

Prioritaskan: (1) penanggung jawab dan inventaris data/alur vendor; (2) identifikasi usia dan mekanisme persetujuan yang tepat, konfigurasi privat dan penilaian dampak/risiko anak; (3) isolasi tenant dan akses minimum pada **seluruh** Supabase/backend, MFA, segregasi lingkungan, enkripsi, backup/pemulihan, batas terdistribusi dan audit antiubah; (4) moderasi dan pelaporan, hak akses/koreksi/hapus, jadwal retensi termasuk backup/vendor, keamanan aplikasi dan uji penetrasi; (5) SOP koreksi konten, penarikan, keluhan, insiden, aksesibilitas dan pengukuran bias; serta (6) izin usaha/PSE, kontrak, pajak, hak cipta dan syarat pembayaran. Tentukan pemilik, bukti uji dan persetujuan peluncuran untuk setiap butir. Lihat `../RELEASE_CHECKLIST.md`.

Rujukan awal dari sumber primer; bukan pendapat hukum dan perlu dicek status/perubahan serta relevansinya saat rilis:

- [UU 27/2022 Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022): data anak termasuk data spesifik dan Pasal 25 mengatur persetujuan orang tua/wali sesuai peraturan.
- [PP 17/2025 pelindungan anak dalam PSE](https://jdih.komdigi.go.id/produk_hukum/view/id/965/t/peraturan+pemerintah+nomor+17+tahun+2025), [Permenkomdigi 9/2026](https://jdih.komdigi.go.id/produk_hukum/view/id/1007/t/peraturan+menteri+komunikasi+dan+digital+nomor+9+tahun+2026), dan [Kepmenkomdigi 142/2026](https://jdih.komdigi.go.id/index.php/produk_hukum/unduh/id/1009/t/keputusan+menteri+komunikasi+dan+digital+nomor+142+tahun+2026): telaah batas usia, penilaian risiko mandiri/pelaporan, verifikasi usia dan persyaratan lain untuk produk/fitur ini. Jangan menganggapnya otomatis berisiko rendah.
- [UU 20/2003 Sistem Pendidikan Nasional](https://peraturan.bpk.go.id/Home/Details/43920): telaah ketentuan yang berlaku dan kewenangan lembaga; jangan menyamakan bukti internal dengan ijazah/kompetensi resmi.
- [UU 28/2014 Hak Cipta](https://peraturan.bpk.go.id/Details/38690/uu-no-28-tahun-2014): pertimbangkan hak moral/ekonomi dan izin penggunaan; telaah khusus hasil AI dan kontribusi bersama.
- [UU 8/1999 Perlindungan Konsumen](https://peraturan.bpk.go.id/Details/45288/uu-no): telaah informasi layanan, harga, pembatalan dan keluhan serta hindari klaim menyesatkan.
- [PP 71/2019 PSTE](https://peraturan.bpk.go.id/Download/112816/PP%20Nomor%2071%20Tahun%202019.pdf) dan [Permenkominfo 5/2020 PSE privat](https://jdih.komdigi.go.id/produk_hukum/view/id/759/t/peraturan+menteri+komunikasi+dan+informatika+nomor+5+tahun+2020) beserta perubahan: telaah layanan kepercayaan, pendaftaran PSE, izin dan ketentuan terbaru.

## Tes

Dari `ai-agents/`: `python -m unittest discover -s tests -v`. Dari `demo/browser-tests/`: `npm ci` lalu `CHROME_PATH=/path/ke/chrome npm test`. Tes API menggunakan Auth/model simulasi dan SQLite sementara; tes browser memakai data serta server simulasi. Ini bukan audit keamanan, tes perangkat fisik atau bukti login Supabase/AI nyata.

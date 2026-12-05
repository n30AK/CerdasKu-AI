# Demo siswa — latihan lokal

Buka `index.html` di browser bersama file `progress.js` di folder yang sama. Tidak diperlukan server, akun, atau API key untuk mencoba demo. Soal dan penilaian adalah contoh lokal; ini **bukan** integrasi Supabase atau AI yang berjalan langsung.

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

Tes mencakup perhitungan progres, zona waktu dan jadwal, migrasi data lama, penyimpanan yang diblokir, serta interaksi halaman menggunakan jsdom. Ini bukan pengujian browser/perangkat penuh atau pengujian Android/Supabase. Untuk siswa sungguhan, grading dan progres harus dilakukan di backend tepercaya dengan autentikasi dan RLS yang diuji.

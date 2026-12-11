# Menghidupkan alur akun (signup, konfirmasi, pemulihan)

Status saat ini: **alur akun belum bisa dipakai siswa sungguhan.** Pendaftaran ditutup
(`disable_signup = true`), `smtp_host` kosong, dan `mailer_autoconfirm = false`. Kode klien
(web + Android) sudah lengkap; yang kurang adalah konfigurasi di dashboard Supabase dan satu
kredensial SMTP yang hanya pemilik proyek boleh memasukkannya.

Dokumen ini disusun supaya langkahnya bisa dijalankan tanpa salah urutan, dan supaya jelas apa
yang **dibuktikan** di setiap langkah.

## Mengapa tidak bisa saya selesaikan sendiri

Membuka pendaftaran tanpa SMTP akan membuat pengguna mendaftar lalu tidak pernah menerima email
konfirmasi — akun mereka menggantung dan tidak bisa dipakai. Itu lebih buruk daripada pendaftaran
yang jelas-jelas tertutup. Jadi urutannya wajib: SMTP dulu, baru buka pendaftaran.

Kredensial SMTP juga tidak boleh masuk ke chat, Git, atau kode klien. Masukkan sendiri di
**Authentication → Emails → SMTP Settings**.

## Langkah 1 · Pilih pengirim email

| Pilihan | Kapan dipakai | Catatan |
|---|---|---|
| Pengirim bawaan Supabase | hanya untuk uji internal | dibatasi ke alamat tim proyek dan ±2 email/jam; **tidak cukup untuk pilot** |
| SMTP pihak ketiga (Resend, Brevo, Mailgun, Postmark, SES) | pilot dan sesudahnya | butuh domain terverifikasi (SPF + DKIM) agar tidak masuk spam |

Untuk pilot sekolah di Indonesia, pilih penyedia yang punya reputasi pengiriman baik dan
izinkan domain kustom. Jangan pakai alamat `@gmail.com` sebagai pengirim.

## Langkah 2 · Isi SMTP di dashboard

**Authentication → Emails → SMTP Settings**, isi host, port, user, password, dan alamat pengirim.
Setelah tersimpan, kolom `smtp_host` pada konfigurasi Auth tidak lagi kosong — itu cara
memverifikasinya tanpa membuka rahasianya.

Jangan mengaktifkan "Confirm email = off" sebagai jalan pintas. Email yang tidak terverifikasi
berarti akun siswa bisa didaftarkan dengan alamat orang lain.

## Langkah 3 · Sesuaikan kebijakan kata sandi

Server sekarang memakai panjang minimum **8** karakter (dibaca ulang lewat Management API pada
2026-12-10) dan klien juga meminta 8 (`demo/auth-callback.js`, formulir aplikasi). Setelan ini
**belum** dibuktikan lewat HTTP karena pendaftaran masih ditutup; jalankan langkah di
`PASSWORD_POLICY_VERIFICATION.md` (setelan + uji 7 lawan 8 karakter) sebelum pilot, dan simpan
keluarannya sebagai bukti.

Pertimbangkan juga mengaktifkan pemeriksaan kata sandi bocor (Have I Been Pwned) sebelum pilot.

## Langkah 4 · Buka pendaftaran secara terkontrol

1. Set `disable_signup = false`.
2. Pastikan **Site URL** tetap
   `https://n30ak.github.io/CerdasKu-AI/cerdasku-ai-mvp/cerdasku-ai/demo/auth-callback.html`
   dan daftar redirect hanya berisi URL persis itu (tanpa wildcard).
3. Batasi risiko dengan menaikkan proteksi penyalahgunaan: aktifkan CAPTCHA (hCaptcha/Turnstile)
   dan periksa rate limit email.

## Langkah 5 · Uji dengan akun siswa sungguhan (bukan data pribadi)

Uji ini butuh satu alamat email nyata yang Anda kendalikan. Urutan yang harus dibuktikan:

| # | Uji | Bukti yang dicari |
|---|---|---|
| 1 | Daftar dengan email non-tim | email konfirmasi **sampai** (cek juga folder spam) |
| 2 | Klik tautan konfirmasi | kembali ke `auth-callback.html`, lalu bisa masuk |
| 3 | Masuk di web | sesi aktif, progres tersimpan |
| 4 | Masuk di Android dengan akun yang sama | katalog ujian termuat (`/rest/v1/subjects`) dan event latihan tersinkron |
| 5 | Lupa kata sandi | email pemulihan sampai, tautan hanya bisa dipakai sekali |
| 6 | Ganti kata sandi lewat callback | berhasil, lalu sesi lama tidak bisa dipakai lagi |
| 7 | Kirim ulang konfirmasi | dibatasi rate limit dan tetap sampai |

Setelah langkah 5 lulus dengan alamat non-tim, alur akun boleh disebut **terverifikasi end-to-end**.
Sebelum itu, dokumentasi harus tetap menyebutnya belum terverifikasi.

## Yang masih terbuka setelah alur akun hidup

- **Belum ada penghapusan akun mandiri.** Siswa tidak bisa menghapus akunnya sendiri, dan belum ada
  kebijakan retensi. Ini gerbang hukum/privasi, bukan pekerjaan teknis kecil.
- **Belum ada model tenant sekolah.** `guru`/`admin` tetap global; migrasi isolasi sudah memastikan
  mereka tidak bisa membaca data siswa lain, tetapi belum ada "guru sekolah X".
- **Belum ada audit keamanan independen**, uji beban, atau rate limit terdistribusi.
- **Konten masih draft.** 627 soal contoh semuanya berstatus `draft` dan belum lolos tinjauan
  hak cipta, jadi belum diimpor sebagai bank soal database.

## Perintah verifikasi cepat (baca-saja)

```bash
# Konfigurasi Auth saat ini, tanpa membuka rahasia:
# gunakan konektor Supabase atau dashboard: disable_signup, smtp_host terisi, mailer_autoconfirm
```

Setelah SMTP terisi dan pendaftaran dibuka, jalankan ulang pemeriksaan metadata:

```bash
psql "$CERDASKU_DB_URL" -f supabase/tests/post_hardening_security_checks.sql
```

Itu memastikan perubahan konfigurasi Auth tidak ikut melonggarkan izin database.

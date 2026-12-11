# Verifikasi kebijakan kata sandi di sisi server

**Status: setelan terverifikasi, perilaku HTTP belum dijalankan dari sini.**
Dokumen ini memisahkan dua hal yang sering dicampur:

| Pertanyaan | Dijawab oleh | Status 2026-12-10 |
|---|---|---|
| Berapa minimum yang **diatur** server? | Management API / Dashboard | **8** — terverifikasi lewat API |
| Apakah sandi 7 karakter benar-benar **ditolak** saat mendaftar? | `password_policy_check.cjs` mode `http` | **belum dijalankan** |

Angka 8 tidak cukup sebagai bukti. Formulir web meminta 8, tetapi sampai 2026-12-10 server masih
menerima 6 — artinya janji di UI bisa dilewati dengan memanggil Auth API langsung. Yang menutup celah
itu hanya perilaku server, dan hanya uji HTTP yang bisa menunjukkannya.

## Fakta yang sudah terbaca dari proyek (`fjofliedfngkipqotbhn`)

Diambil ulang 2026-12-10 lewat Management API (baca-saja):

```
password_min_length           8      ← terkunci, sesuai janji UI
password_hibp_enabled         false  ← opsional; disarankan sebelum pilot
password_required_characters  null   ← tidak ada syarat kelas karakter
security_captcha_enabled      false  ← belum ada CAPTCHA
disable_signup                true   ← pendaftaran masih ditutup
mailer_autoconfirm            false
smtp_host                     null   ← belum ada SMTP kustom
```

Dua konsekuensi jujur:

- **`password_min_length = 8` sekarang benar**, tetapi belum dibuktikan lewat HTTP.
- **Uji HTTP tidak bisa dilakukan pada proyek ini** selama `disable_signup = true`: permintaan
  pendaftaran akan ditolak karena pendaftaran ditutup, bukan karena sandinya lemah. Skrip ini
  sengaja **gagal** dalam kondisi itu (lihat "hasil tidak konklusif"), bukan melaporkan lulus.

## Kalau Anda memakai Windows

Error `Cannot find module` dan `The argument '.\supabase\scripts\check-password-policy.ps1' to the -File parameter does not exist` muncul karena PowerShell dijalankan dari `C:\Users\<nama>`, sementara berkasnya ada di dalam repo. Prompt `PS C:\Users\n30ak>` adalah petunjuknya. Pilih satu jalur:

### Jalur A · repo belum ada di komputer ini (tanpa git clone)

Unduh berkas pembungkus ke satu folder, lalu jalankan dari folder itu:

```powershell
cd $env:USERPROFILE\Desktop
New-Item -ItemType Directory -Force cerdasku-check | Out-Null
cd cerdasku-check
Invoke-WebRequest -UseBasicParsing -OutFile check-password-policy.ps1 `
  https://raw.githubusercontent.com/n30AK/CerdasKu-AI/main/cerdasku-ai-mvp/cerdasku-ai/supabase/scripts/check-password-policy.ps1
powershell -ExecutionPolicy Bypass -File .\check-password-policy.ps1
```

Saat dijalankan di luar repo, pembungkus itu **mengunduh sendiri** `password_policy_check.cjs` dari repo ke subfolder `.cerdasku-password-check\`, memeriksa bentuk berkasnya, lalu menjalankannya. Yang diunduh hanya skrip uji publik; tidak ada kredensial yang dikirim atau disimpan, dan subfolder itu di-ignore git. Bila unduhan gagal, alternatifnya `git clone https://github.com/n30AK/CerdasKu-AI.git`.

### Jalur B · repo sudah ada (paling rapi)

```powershell
cd <tempat-repo>\CerdasKu-AI\cerdasku-ai-mvp\cerdasku-ai
powershell -ExecutionPolicy Bypass -File .\supabase\scripts\check-password-policy.ps1
```

Perintah `cd` itu bukan formalitas: `-File` menerima path **relatif terhadap folder Anda sekarang**, jadi tanpa `cd` berkasnya memang tidak ada di `C:\Users\n30ak`.

### Jalur C · manual, tanpa pembungkus

```powershell
cd <tempat-repo>\CerdasKu-AI\cerdasku-ai-mvp\cerdasku-ai\supabase\tests
$env:SUPABASE_ACCESS_TOKEN = 'sbp_...'
$env:CERDASKU_PROJECT_REF  = 'fjofliedfngkipqotbhn'
$env:CERDASKU_PASSWORD_CHECK_MODE = 'config-only'
node .\password_policy_check.cjs
Remove-Item Env:\SUPABASE_ACCESS_TOKEN
```

`export` tidak ada di PowerShell; gunakan `$env:`. Di CMD: `set CERDASKU_PASSWORD_CHECK_MODE=config-only`.

### Uji perilaku (Langkah 2) di Windows

```powershell
powershell -ExecutionPolicy Bypass -File .\check-password-policy.ps1 `
  -Mode http -Url https://<ref>.supabase.co -PositiveControl
```

(Hapus `cd`/path bila Anda memakai Jalur A, dan sesuaikan nama berkasnya.)

Jangan menempel token ke berkas `.txt`, `.env` yang ter-commit, atau percakapan. Pembungkus meminta
token lewat input tersembunyi dan menghapus variabelnya di blok `finally`, termasuk saat gagal.

## Langkah 1 · Verifikasi setelan (tanpa kata sandi, tanpa menulis apa pun)

Butuh *personal access token* dari Dashboard → **Account → Access Tokens** (`sbp_...`). Token ini
bukan service key dan tidak pernah masuk repo, APK, atau percakapan.

```bash
cd supabase/tests
export SUPABASE_ACCESS_TOKEN='sbp_...'      # jangan ditempel ke chat/issue
export CERDASKU_PROJECT_REF='fjofliedfngkipqotbhn'
export CERDASKU_PASSWORD_CHECK_MODE='config-only'
node password_policy_check.cjs
```

Keluaran yang diharapkan:

```
LULUS (setelan): password_min_length = 8 (minimum 8).
Pemeriksaan sandi bocor (HIBP): mati (opsional, tapi disarankan).
Catatan: mode ini hanya membaca setelan. Bukti bahwa sandi 7 karakter DITOLAK butuh mode http.
```

Skrip **gagal** bila `password_min_length` < 8, bila kolomnya tidak ada di respons (tidak
diasumsikan aman), atau bila token ditolak. Jangan menyimpulkan apa pun dari mode ini soal perilaku.

## Langkah 2 · Bukti perilaku lewat HTTP (perlu proyek sekali pakai)

Proyek ini tidak bisa dipakai selama pendaftaran ditutup. Pilih salah satu:

**A. Proyek Supabase sekali pakai (disarankan).** Buat proyek gratis baru, terapkan
`supabase/migrations/*.sql` berurutan (atau cukup setelan Auth-nya), lalu:

1. Authentication → Sign In / Providers: **Enable email** dan **matikan "Confirm email"**.
   Tanpa ini, hasilnya tidak konklusif karena akun baru tidak bisa dipakai.
2. Authentication → Providers → Email: **Minimum password length = 8**.
3. Aktifkan **Allow new users to sign up**.

**B. Proyek nyata setelah pendaftaran dibuka**, dengan konsekuensi membuat akun sungguhan — lihat
peringatan di bagian berikut. Jangan lakukan pada proyek yang berisi data pelajar nyata.

Jalankan, hanya dengan nilai dari lingkungan:

```bash
cd supabase/tests
export CERDASKU_PASSWORD_CHECK_CONFIRM='DISPOSABLE_PROJECT'
export CERDASKU_PASSWORD_CHECK_URL='https://<ref>.supabase.co'
export CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY='sb_publishable_...'
export CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL='1'
node password_policy_check.cjs
```

Keluaran lulus (dua arah):

```
LULUS (perilaku): signup dengan sandi 7 karakter ditolak server (status 422, rejected-password).
Kontrol positif: sandi 8 karakter diterima (status 200), jadi server tidak menolak semuanya.
Satu akun uji sandi-8 mungkin sudah dibuat: hapus lewat Dashboard bila ada.
Ini membuktikan kebijakan di sisi server, bukan hanya validasi formulir.
Tidak ada sesi, surel, atau sandi yang dicetak.
```

### Kenapa ada kontrol positif

Uji negatif saja lemah: server yang menolak **semua** pendaftaran, atau endpoint yang rusak, juga
akan "menolak" sandi 7 karakter. Karena itu `CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL=1` mengirim
sandi 8 karakter dan mewajibkan jawabannya **bukan** penolakan sandi lemah. Bila 8 juga ditolak,
skrip gagal dengan pesan bahwa hasil negatifnya tidak bermakna.

### Hasil yang mungkin muncul, dan artinya

| Keluaran | Arti | Tindakan |
|---|---|---|
| `rejected-password` | server menolak 7 karakter | **lulus**, simpan log keluaran ini sebagai bukti |
| `Server MENERIMA sandi 7 karakter` | kebijakan tidak berlaku | **gagal**: setelan belum tersimpan/terbaca Auth |
| `Pendaftaran ditutup … TIDAK terbukti` | ditolak karena alasan lain | gagal; pakai proyek sekali pakai |
| `Kena rate limit email` | batas bawaan 2 email/jam | tidak konklusif; ulangi nanti |
| `Jawaban tak terduga` | mis. `email_exists` | tidak konklusif; jangan dihitung lulus |
| `Access token ditolak` | token salah/kedaluwarsa | perbaiki token, bukan kode |

## Yang WAJIB dibereskan setelah uji HTTP

Uji ini membuat akun sintetis. Akun **bukan** pelajar dan tidak boleh dipakai sebagai akun uji
login/RLS.

1. Hapus akun berdomain `example.invalid` (domain yang tidak bisa menerima email sungguhan) lewat
   Dashboard → Authentication → Users, atau:
   ```bash
   export CERDASKU_PASSWORD_CHECK_SERVICE_KEY='sb_secret_...'   # hanya di lingkungan lokal
   ```
   Skrip menyediakan `deleteSyntheticUser()` untuk itu, tetapi penghapusan manual di Dashboard lebih
   mudah diaudit. **Jangan** menaruh service key di repo, APK, browser, atau percakapan.
2. Catat bukti di `DEPLOYMENT_RECORD_20261210.md`: tanggal, proyek, keluaran skrip, penghapus akun.
   Tanpa catatan, ini kembali menjadi klaim tanpa jejak.

## Batas pengujian ini

- Membuktikan **penolakan panjang minimum** lewat HTTP. Tidak membuktikan HIBP, CAPTCHA, syarat
  kelas karakter, atau pembatasan laju percobaan login.
- Tidak menguji alur email sungguhan (konfirmasi/pemulihan) — itu tetap butuh SMTP dan akun nyata.
- Tidak menggantikan uji klien: formulir web dan Android tetap harus memakai 8 agar pesan errornya
  konsisten, tetapi aturan server adalah yang mengikat.
- Skrip **tidak** memanggil endpoint apa pun bila konfirmasi/URL/kunci tidak valid; semua kegagalan
  konfigurasi berhenti sebelum jaringan.

## Menjalankan tes skripnya sendiri (offline, tanpa jaringan)

```bash
cd supabase/tests && npx node --test password_policy_check.test.cjs
```

18 uji dengan HTTP tiruan: memastikan skrip **gagal** saat server menerima sandi 7, saat pendaftaran
ditutup, saat kena rate limit, saat jawaban tak terduga, saat `password_min_length` hilang atau < 8,
dan saat kontrol positif juga ditolak — serta memastikan sandi/surel tidak pernah dicetak atau
ditaruh di URL.

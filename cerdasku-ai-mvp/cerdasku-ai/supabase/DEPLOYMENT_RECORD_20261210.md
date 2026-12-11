# Catatan deploy · 10 Desember 2026

Lima migrasi **diterapkan** ke proyek CerdasKu `fjofliedfngkipqotbhn` (region `ap-northeast-1`) pada
2026-12-10: tiga untuk isolasi data siswa dan penjaga kolom profil, lalu dua untuk penghapusan akun.
Ini catatan operator, bukan klaim bahwa aplikasi siap produksi.

| # | Migrasi | Versi tercatat | Waktu (UTC) |
|---|---|---|---|
| 1 | `limit_student_data_access` | `20261210091859` | 2026-12-10 |
| 2 | `protect_profile_privilege_columns` | menyusul setelah #1 | 2026-12-10 |
| 3 | `protect_profile_privilege_columns_invoker_fix` | menyusul setelah #2 | 2026-12-10 |
| 4 | `account_deletion_foreign_keys` | `20261210140000` | 2026-12-10 |
| 5 | `anonymize_agent_logs_on_delete` | menyusul setelah #4 | 2026-12-10 |

Migrasi #1 diterapkan lewat migration manager Supabase setelah bukti di
`PROJECT_AUDIT_20261208.md` §4b. Isinya identik dengan berkas di repositori, termasuk
`grant select on public.subjects to authenticated` yang membuat Android tetap bisa memuat katalog.

## Penghapusan akun (migrasi #4 dan #5)

Diverifikasi dengan kueri baca-saja ke proyek nyata: 7 foreign key menunjuk `public.profiles`,
tidak ada lagi `NO ACTION`/`RESTRICT`. Aksi per tabel:

| Tabel | Aksi saat profil dihapus |
|---|---|
| `attempts`, `student_badges`, `topic_progress`, `leaderboard_snapshots` | `CASCADE` |
| `agent_logs` | `SET NULL` + trigger `anonymize_deleted_student_logs` (BEFORE DELETE) mengosongkan `input` |
| `materials`, `quizzes` | `SET NULL` (konten staf tetap ada, penulis jadi null) |

Probe perilaku dijalankan sebagai satu blok `do$$ … raise exception` sehingga **seluruh transaksi
di-rollback** dan tidak ada akun uji yang tertinggal (kueri lanjutan: 0 baris sisa). Hasil:
`kept_transcript=1` (baris log tetap ada dengan `output` dan `tokens_used` utuh),
`prompt_cleared=true` (`input` kosong), `orphan_links=0` (tidak ada log yang menunjuk akun terhapus).

Trigger sengaja **BEFORE** delete: aksi FK `SET NULL` berjalan pada delete yang sama, sehingga trigger
AFTER sudah melihat baris tanpa pemilik dan tidak bisa tahu baris mana milik akun yang dihapus.
Kesalahan ini sempat terjadi dan tertangkap oleh tes, bukan oleh pembacaan kode.

## Bukti pasca-deploy (dijalankan pada proyek nyata)

**Metadata** — `post_hardening_security_checks.sql` dijalankan baca-saja: **lulus tanpa exception**.
Cakupannya: RLS aktif di 15 tabel, tidak ada privilege `anon` sama sekali, tidak ada
`TRUNCATE`/`TRIGGER`/`REFERENCES` untuk `anon`/`authenticated`, 7 policy restriktif
`owner boundary` ada dengan ekspresi yang benar, grant kolom profil hanya 4 kolom, dan tidak ada
keanggotaan role untuk peran API.

**Perilaku sebagai role `authenticated` asli** (bukan simulasi), di dalam transaksi yang di-rollback:

| Uji | Hasil |
|---|---|
| `select count(*) from public.subjects` | **8 baris** — katalog untuk Android tetap terbaca |
| `select count(*) from public.profiles` | **1 baris** — hanya profil sendiri |
| `select count(*) from public.catalog_practice_events` | **0 baris** — hanya baris sendiri |
| `select count(*) from public.questions` | **0 baris** — kunci jawaban tidak bocor |
| `select ... from public.agent_logs` | **permission denied** — sesuai rancangan |

**Penjaga `role`** — dengan sengaja memberi `grant update on public.profiles to authenticated`
lalu mencoba `update public.profiles set role='admin'` sebagai `authenticated`:

```
ERROR: 42501: client roles cannot change privilege columns on public.profiles
```

Jadi meskipun suatu hari ada grant kolom/tabel yang keliru, siswa tetap tidak bisa menaikkan
dirinya menjadi `guru`/`admin`. Transaksi di-rollback; grant tersebut **tidak** tertinggal.

### Koreksi penting pada percobaan pertama penjaga ini

Versi pertama trigger penjaga dibuat `SECURITY DEFINER` dan memakai `auth.role()`. Dua-duanya
salah, dan tes offline tidak menangkapnya pada percobaan pertama:

- Di dalam fungsi `SECURITY DEFINER`, `current_user` berubah menjadi **pemilik fungsi**, sehingga
  penjaga tidak pernah aktif. Diuji di proyek nyata: dengan grant lebar, siswa **masih bisa**
  mengubah `role` menjadi `admin`.
- Memfilter memakai `auth.role()` justru memblokir jalur penilaian server sendiri, karena klaim JWT
  tetap `authenticated` saat `submit_answer()` menulis XP atas nama siswa.

Perbaikan: fungsi dijadikan **`SECURITY INVOKER`** (default) sehingga `current_user` adalah pemanggil
sebenarnya. Sesudah perbaikan, diuji ulang di proyek nyata:

| Uji | Hasil |
|---|---|
| siswa `update profiles set role='admin'` dengan grant lebar | **ditolak 42501** |
| `submit_answer()` memberi XP dan menjadwalkan ulang | **berhasil**, 10 XP, `next_review` terisi |

Jalannya tes lengkap diulang **6 kali** tanpa kegagalan; kegagalan acak sebelumnya hilang.

## Yang berubah bagi pengguna

- `anon` kehilangan seluruh akses tabel. Halaman web demo memakai data lokal, jadi tidak terpengaruh.
- `guru`/`admin` tidak lagi bisa membaca data siswa lain. Ini disengaja: belum ada model
  per-sekolah, dan akses lintas siswa tanpa desain tenant tidak boleh ada.
- `authenticated` hanya bisa: baca 4 tabel personal miliknya, baca `subjects`, ubah 4 kolom profil,
  dan baca/tulis event latihan miliknya.

## Yang belum berubah dan masih menjadi gerbang

- **Pendaftaran masih ditutup** (`disable_signup = true`) dan `smtp_host` masih kosong, jadi belum
  ada siswa yang bisa mendaftar atau menerima email konfirmasi/pemulihan.
- 627 soal contoh di `demo/exam-bank.js` **semuanya berstatus `draft`**; belum ada yang lolos
  tinjauan hak cipta, jadi belum diimpor sebagai konten database.
- Belum ada model tenant sekolah, penghapusan akun mandiri, audit keamanan independen, atau uji
  beban. Rate limit masih per proses.
- Uji ini tidak menyentuh JWT/PostgREST nyata, perangkat fisik, atau pemulihan `pg_dump` sungguhan.

## Rollback

`supabase/tests/pre_deployment_grants_snapshot.sql` menyimpan grant sebelum perubahan (29 baris
`grant …` siap tempel). Untuk migrasi #2, cukup:

```sql
drop trigger if exists trg_protect_profile_privileges on public.profiles;
drop function if exists public.protect_profile_privilege_columns();
```

Versi yang berlaku sekarang adalah `security invoker`; bila pernah membuatnya ulang secara manual,
pastikan `prosecdef = false` (lihat `pg_proc`). Versi definer **tidak** melindungi apa pun.

Rollback migrasi #1 akan **membuka kembali** akses `anon` dan `TRUNCATE`; lakukan hanya bila
ada alasan yang lebih kuat daripada risiko yang ditutupnya.

# Pemeriksaan kebijakan kata sandi
#
# Kenapa ada berkas ini: kesalahan paling umum saat menjalankan
# `node password_policy_check.cjs` di Windows adalah menjalankannya dari
# C:\Users\<nama> sehingga Node melaporkan "Cannot find module", lalu memakai
# `export` yang tidak dikenal PowerShell. Skrip ini selalu mencari berkas ujinya
# relatif terhadap lokasi skrip ini sendiri, mengisi variabel untuk proses Node
# saja, dan membersihkannya lagi setelah selesai.
#
# Pemakaian, JIKA repo sudah ada di komputer Anda (dari folder mana pun):
#   powershell -ExecutionPolicy Bypass -File .\supabase\scripts\check-password-policy.ps1
#   powershell -ExecutionPolicy Bypass -File .\supabase\scripts\check-password-policy.ps1 `
#     -Mode http -Url https://<ref>.supabase.co -PositiveControl
#
# Pemakaian, JIKA repo BELUM ada (tanpa git clone). Jalankan dari foldernya sendiri
# (mis. C:\Users\<nama>\Desktop) setelah mengunduh berkas .ps1 ini:
#   powershell -ExecutionPolicy Bypass -File .\check-password-policy.ps1 -DownloadOnly
#   powershell -ExecutionPolicy Bypass -File .\check-password-policy.ps1
# Opsi -DownloadOnly mengunduh password_policy_check.cjs dari repo ke folder
# .cerdasku-password-check\ di sebelah berkas ini. Yang diunduh hanya skrip uji
# publik; tidak ada kredensial yang dikirim atau disimpan.
#
# Tidak ada rahasia yang ditulis ke disk. Token dibaca dari variabel lingkungan
# proses ini atau diminta lewat prompt yang tidak ditampilkan.

[CmdletBinding()]
param(
  # config-only = baca setelan saja (butuh access token)
  # http        = buktikan sandi 7 ditolak (butuh proyek sekali pakai)
  [ValidateSet('config-only', 'http')]
  [string]$Mode = 'config-only',

  [string]$ProjectRef = 'fjofliedfngkipqotbhn',

  # Untuk -Mode http: origin proyek sekali pakai, mis. https://abcdefghijkl.supabase.co
  [string]$Url,

  # Kirim juga sandi 8 karakter supaya hasilnya dua arah, bukan hanya negatif.
  [switch]$PositiveControl,

  # Unduh saja password_policy_check.cjs dari repo (dipakai bila tidak ada clone).
  [switch]$DownloadOnly
)

$ErrorActionPreference = 'Stop'

# 1. Temukan skrip uji. Dua kemungkinan, dan keduanya sah:
#    a) berkas ini ada di dalam clone repo  -> PSScriptRoot\..\.. = folder proyek
#    b) berkas ini diunduh sendiri ke folder lain -> unduh skripnya di samping sini
$projectRoot = $null
$candidate = Join-Path (Join-Path $PSScriptRoot '..\..') 'supabase\tests\password_policy_check.cjs'
if (Test-Path -LiteralPath $candidate) {
  $projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
  $scriptPath = $candidate
}
else {
  $downloadRoot = Join-Path $PSScriptRoot '.cerdasku-password-check'
  $scriptPath = Join-Path $downloadRoot 'password_policy_check.cjs'
  $remote = 'https://raw.githubusercontent.com/n30AK/CerdasKu-AI/main/cerdasku-ai-mvp/cerdasku-ai/supabase/tests/password_policy_check.cjs'

  if (-not (Test-Path -LiteralPath $scriptPath) -or $DownloadOnly) {
    Write-Host 'Berkas tidak ditemukan di clone repo; mengunduh skrip uji dari GitHub.'
    Write-Host "Tujuan: $scriptPath"
    New-Item -ItemType Directory -Force -Path $downloadRoot | Out-Null
    # Windows PowerShell 5.1 default ke TLS 1.0 di Windows lama; GitHub menolaknya.
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
    $sources = @(
      $remote,
      'https://github.com/n30AK/CerdasKu-AI/raw/main/cerdasku-ai-mvp/cerdasku-ai/supabase/tests/password_policy_check.cjs'
    )
    $lastError = $null
    foreach ($source in $sources) {
      try {
        Invoke-WebRequest -Uri $source -OutFile $scriptPath -UseBasicParsing -TimeoutSec 30
        $lastError = $null
        break
      }
      catch { $lastError = $_.Exception.Message }
    }
    if ($lastError) {
      throw "Unduhan gagal ($lastError). Alternatif tanpa unduh: jalankan 'git clone https://github.com/n30AK/CerdasKu-AI.git' lalu pakai berkas .ps1 dari dalam repo."
    }
    # Skrip ini hanya boleh memakai modul bawaan Node; tolak bila bentuknya berubah.
    $head = Get-Content -LiteralPath $scriptPath -TotalCount 5 -ErrorAction Stop
    if (-not ($head -match "use strict") -or -not ($head -match 'password')) {
      Remove-Item -LiteralPath $scriptPath -Force
      throw 'Berkas yang diunduh tidak terlihat seperti skrip uji yang benar; berkas dihapus.'
    }
    Write-Host 'Unduhan selesai. Berkas hanya berisi skrip uji, tanpa kredensial.' -ForegroundColor Green
    Write-Host ''
  }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js tidak ditemukan di PATH. Pasang Node 20 atau lebih baru dari https://nodejs.org lalu buka PowerShell baru.'
}
if ($DownloadOnly) {
  Write-Host "Selesai (hanya unduh). Jalankan lagi tanpa -DownloadOnly untuk memeriksa:" -ForegroundColor Green
  Write-Host "  powershell -ExecutionPolicy Bypass -File $($MyInvocation.MyCommand.Path)"
  return
}

Write-Host "Mode   : $Mode"
Write-Host "Skrip  : $scriptPath"
Write-Host ''

# 2. Isi variabel lingkungan HANYA untuk proses Node ini; jangan tulis ke berkas.
$env:CERDASKU_PASSWORD_CHECK_MODE = $Mode

if ($Mode -eq 'config-only') {
  $env:CERDASKU_PROJECT_REF = $ProjectRef
  if (-not $env:SUPABASE_ACCESS_TOKEN) {
    $secure = Read-Host -Prompt 'Tempel Supabase access token (sbp_..., input tersembunyi)' -AsSecureString
    $env:SUPABASE_ACCESS_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
      [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
    $secure.Dispose()
  }
  if (-not $env:SUPABASE_ACCESS_TOKEN.StartsWith('sbp_')) {
    throw 'Access token harus diawali "sbp_". Buat di Dashboard -> Account -> Access Tokens.'
  }
}
else {
  if (-not $Url) { throw 'Untuk -Mode http, isi -Url https://<ref>.supabase.co milik proyek SEKALI PAKAI.' }
  if (-not $env:CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY) {
    $env:CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY = Read-Host -Prompt 'Tempel publishable key (sb_publishable_...)'
  }
  $env:CERDASKU_PASSWORD_CHECK_URL = $Url
  $env:CERDASKU_PASSWORD_CHECK_CONFIRM = 'DISPOSABLE_PROJECT'
  if ($PositiveControl) { $env:CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL = '1' }
  Write-Warning 'Mode http membuat satu akun uji berdomain example.invalid. Hapus akun itu setelah selesai.'
}

# 3. Jalankan, lalu bersihkan variabel dari sesi ini.
try {
  & node $scriptPath
  $code = $LASTEXITCODE
}
finally {
  Remove-Item Env:\SUPABASE_ACCESS_TOKEN -ErrorAction SilentlyContinue
  Remove-Item Env:\CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY -ErrorAction SilentlyContinue
  Remove-Item Env:\CERDASKU_PASSWORD_CHECK_CONFIRM -ErrorAction SilentlyContinue
  Remove-Item Env:\CERDASKU_PASSWORD_CHECK_URL -ErrorAction SilentlyContinue
  Remove-Item Env:\CERDASKU_PASSWORD_CHECK_MODE -ErrorAction SilentlyContinue
  Remove-Item Env:\CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL -ErrorAction SilentlyContinue
}

if ($code -ne 0) {
  Write-Host ''
  Write-Host "GAGAL (exit $code). Baca baris 'GAGAL:' di atas - skrip sengaja tidak melaporkan lulus saat hasilnya ambigu." -ForegroundColor Red
  exit $code
}
Write-Host ''
Write-Host 'Selesai tanpa error.' -ForegroundColor Green

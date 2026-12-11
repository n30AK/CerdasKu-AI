# Pemeriksaan kebijakan kata sandi
#
# Kenapa ada berkas ini: kesalahan paling umum saat menjalankan
# `node password_policy_check.cjs` di Windows adalah menjalankannya dari
# C:\Users\<nama> sehingga Node melaporkan "Cannot find module", lalu memakai
# `export` yang tidak dikenal PowerShell. Skrip ini selalu mencari berkas ujinya
# relatif terhadap lokasi skrip ini sendiri, mengisi variabel untuk proses Node
# saja, dan membersihkannya lagi setelah selesai.
#
# Pemakaian (dari folder mana pun di Windows):
#   powershell -ExecutionPolicy Bypass -File .\supabase\scripts\check-password-policy.ps1
#   powershell -ExecutionPolicy Bypass -File .\supabase\scripts\check-password-policy.ps1 `
#     -Mode http -Url https://<ref>.supabase.co -PositiveControl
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
  [switch]$PositiveControl
)

$ErrorActionPreference = 'Stop'

# 1. Cari skrip uji relatif terhadap lokasi berkas ini, bukan folder Anda sekarang.
#    PSScriptRoot = <proyek>\supabase\scripts, jadi dua tingkat ke atas = <proyek>.
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$scriptPath = Join-Path $projectRoot 'supabase\tests\password_policy_check.cjs'
if (-not (Test-Path -LiteralPath $scriptPath)) {
  throw "Skrip tidak ditemukan: $scriptPath. Pastikan folder ini adalah checkout repo CerdasKu-AI."
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js tidak ditemukan di PATH. Pasang Node 20 atau lebih baru.'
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

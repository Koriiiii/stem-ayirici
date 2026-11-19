<#
  Stem Ayırıcı – Windows kurulum dosyası (.exe) üretir.

  Kullanım (PowerShell, proje klasöründe):
      .\scripts\build-windows.ps1 -Variant cpu     # Evrensel: AMD / Intel / NVIDIA, işlemci ile çalışır (küçük)
      .\scripts\build-windows.ps1 -Variant cuda    # NVIDIA: ekran kartı hızlandırmalı (büyük, çok hızlı)

  Gerekenler: Python 3.11 (py launcher), Node.js 20+, ~15 GB boş disk.
  Çıktı: desktop\dist\StemAyirici-Kurulum-<Evrensel|NVIDIA>-<sürüm>.exe
#>
param(
  [ValidateSet("cpu", "cuda")][string]$Variant = "cpu"
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Run($label, [scriptblock]$block) {
  Write-Host "`n=== $label ===" -ForegroundColor Cyan
  & $block
  if ($LASTEXITCODE -ne 0) { throw "$label basarisiz (kod $LASTEXITCODE)" }
}

$torchIndex = if ($Variant -eq "cuda") { "https://download.pytorch.org/whl/cu128" } else { "https://download.pytorch.org/whl/cpu" }
$env:STEM_VARIANT = if ($Variant -eq "cuda") { "NVIDIA" } else { "Evrensel" }

Run "1/5 Arayuz (Next.js) derleniyor" {
  Push-Location frontend
  npm install
  if ($LASTEXITCODE -eq 0) { npm run build }
  Pop-Location
}

$venv = Join-Path $root "backend\.venv-build"
if (-not (Test-Path $venv)) {
  Run "2/5 Python ortami olusturuluyor" { py -3.11 -m venv $venv }
}
$py = Join-Path $venv "Scripts\python.exe"

Run "2/5 Python paketleri (torch: $Variant)" {
  & $py -m pip install --upgrade pip
  & $py -m pip install "torch==2.7.1" "torchaudio==2.7.1" --index-url $torchIndex
  if ($LASTEXITCODE -eq 0) { & $py -m pip install -r backend\requirements.txt -r backend\requirements-build.txt }
}

Run "3/5 Yapay zeka modeli indiriliyor (cevrimdisi kullanim icin)" { & $py scripts\fetch_model.py }

Run "4/5 Backend (PyInstaller) paketleniyor" {
  Push-Location backend
  & $py -m PyInstaller backend.spec --noconfirm
  Pop-Location
}

Run "5/5 Kurulum dosyasi (Electron) uretiliyor" {
  Push-Location desktop
  npm install
  if ($LASTEXITCODE -eq 0) { npm run dist }
  Pop-Location
}

Write-Host "`nHazir:" -ForegroundColor Green
Get-ChildItem desktop\dist\*.exe | ForEach-Object { Write-Host "  $($_.FullName)  ($([math]::Round($_.Length/1MB)) MB)" }

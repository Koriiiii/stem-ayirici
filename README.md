# Stem Ayırıcı – AI Stem Splitter & Mixer (Windows masaüstü uygulaması)

Ses dosyasını (MP3/WAV/FLAC) Meta **Demucs `htdemucs_6s`** ile 6 kanala (Vokal, Davul, Bas, Gitar, Piyano, Diğer) ayırır; kanalları gerçek zamanlı miksler (mute/solo/ses), WAV/MP3 olarak dışa aktarır. Tamamen **çevrimdışı** çalışır, model kurulum dosyasının içindedir.

```
desktop/    Electron kabuğu (pencere, motoru başlatır/kapatır) + electron-builder (.exe)
backend/    FastAPI + Demucs  → PyInstaller ile stem-backend.exe
frontend/   Next.js (statik export) + Tailwind + Web Audio mikser
scripts/    build-windows.ps1 (tek komutla .exe), fetch_model.py
.github/    build-windows.yml (GitHub Actions: Windows'ta otomatik derleme)
```

Çalışma düzeni: Electron boş bir yerel porta `stem-backend.exe`'yi başlatır → backend hem API'yi hem arayüzü (`frontend/out`) sunar → pencere `http://127.0.0.1:<port>`'u açar. Veriler `%APPDATA%\Stem Ayırıcı` altında tutulur (kayıt: `backend.log`).

## İki sürüm

| Sürüm | Kimler için | Hız | Boyut |
|---|---|---|---|
| **Evrensel** (`cpu`) | AMD, Intel, NVIDIA – her PC | İşlemci ile (daha yavaş) | ~0.5 GB |
| **NVIDIA** (`cuda`) | NVIDIA ekran kartlı PC'ler (GTX 900 → RTX 50) | GPU ile (çok hızlı) | ~2–3 GB |

> AMD ekran kartları Demucs/PyTorch'ta Windows'ta GPU hızlandırması desteklemez; AMD'li PC'lerde **Evrensel** sürüm işlemci ile çalışır.
> NVIDIA sürümü kart yoksa/sürücü eskiyse kendiliğinden işlemciye düşer.

## .exe nasıl üretilir

### A) GitHub Actions (önerilen – Windows kurmana gerek yok)
1. Projeyi bir GitHub deposuna yükle (`git remote add origin …` + `git push`).
2. GitHub → **Actions → "Windows kurulum dosyasi (.exe)" → Run workflow**.
3. Bitince (≈20–40 dk) çalıştırmanın altındaki **Artifacts** bölümünden `StemAyirici-Evrensel` ve/veya `StemAyirici-NVIDIA` dosyasını indir, içindeki `…Kurulum….exe`'yi Windows'ta çalıştır.
   - NVIDIA kurulum dosyası 2 GB sınırını aşarsa aynı artifact içindeki `…Tasinabilir….7z` (kurulumsuz sürüm) kullanılabilir: aç, `StemAyirici.exe`'yi çalıştır.

### B) Kendi Windows PC'nde
Python 3.11 + Node 20 kurulu olsun, PowerShell'de:
```powershell
.\scripts\build-windows.ps1 -Variant cpu     # Evrensel
.\scripts\build-windows.ps1 -Variant cuda    # NVIDIA
```
Çıktı: `desktop\dist\StemAyirici-Kurulum-….exe`

## Geliştirme (Mac/Linux/Windows)
```bash
# Backend
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
# Arayüz
cd ../frontend && npm install && npm run build      # → frontend/out
# Masaüstü penceresi (backend'i .venv'den başlatır)
cd ../desktop && npm install && npm start
```
Sadece tarayıcıda: `python backend/run_server.py --port 8000` → http://127.0.0.1:8000

## Ayarlar (ortam değişkenleri)
| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `DEMUCS_DEVICE` | otomatik | `cuda` / `mps` / `cpu` (otomatik: CUDA → MPS → CPU; hata olursa CPU'ya düşer) |
| `DEMUCS_MODEL` | `htdemucs_6s` | `htdemucs` = 4 kanal, `htdemucs_ft` = 4 kanal daha kaliteli ama ~4x yavaş |
| `DEMUCS_SHIFTS` | `1` | Artırmak kaliteyi artırır, süreyi uzatır |
| `DEMUCS_OVERLAP` | `0.25` | Demucs varsayılanı; düşürmek hızlandırır ama kaliteyi azaltır |
| `CACHE_MAX_ITEMS` | `5` | Aynı dosya tekrar yüklenince anında sonuç (hash önbelleği) |
| `MAX_UPLOAD_MB` | `100` | Yükleme sınırı |

## Senkronizasyon
Tüm stem'ler tek `AudioContext` içinde `BufferSource → GainNode → Master` zinciriyle, **aynı `when` zamanı + aynı offset** ile başlatılır; konum `ctx.currentTime` ile hesaplanır. Mute/Solo yalnızca GainNode değerlerini tıklamasız (`setTargetAtTime`) değiştirir. "Export Mix", `OfflineAudioContext` ile gerçek zamandan hızlı WAV (16-bit) render eder; MP3 seçeneği 320 kbps encode için backend'i kullanır.

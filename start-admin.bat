@echo off
:: Yonetici yetkisi (UAC) kontrolu - DNS, MTU ve ag ayarlarini tek tikla uygulamak icin
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo [NetPulse KOCHAN] Yonetici yetkisi isteniyor...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
title NetPulse KOCHAN [YONETICI] — Akilli Ag Teshis ve Modem Kontrol Merkezi
cd /d "%~dp0"
if not exist "node_modules" (
  echo [NetPulse KOCHAN] Bagimliliklar yukleniyor...
  call npm install
)
if not exist "dist\index.html" (
  echo [NetPulse KOCHAN] Arayuz derleniyor...
  call npm run build
)
echo [NetPulse KOCHAN] Yonetici modunda baslatiliyor: http://127.0.0.1:3845
start "" http://127.0.0.1:3845
node server/index.js
pause

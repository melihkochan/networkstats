@echo off
title NetPulse KOCHAN — Akilli Ag Teshis ve Modem Kontrol Merkezi
cd /d "%~dp0"
if not exist "node_modules" (
  echo [NetPulse KOCHAN] Bagimliliklar yukleniyor...
  call npm install
)
if not exist "dist\index.html" (
  echo [NetPulse KOCHAN] Arayuz derleniyor...
  call npm run build
)
echo [NetPulse KOCHAN] Sunucu baslatiliyor: http://127.0.0.1:3845
start "" http://127.0.0.1:3845
node server/index.js
pause

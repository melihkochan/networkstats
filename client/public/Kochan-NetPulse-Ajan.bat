@echo off
chcp 65001 >nul
title Kochan NetPulse — Yerel Ajan (Tam Mod)
color 0B
echo.
echo  ============================================================
echo    Kochan NetPulse — Yerel Ag ve Modem Ajani (Tam Mod)
echo  ============================================================
echo.

:: 1. Node.js kontrolu (yoksa winget ile otomatik kurulum oner)
where node >nul 2>&1
if %errorlevel% neq 0 (
  echo  [!] Bilgisayarinizda Node.js kurulu degil.
  echo  [*] Windows winget ile Node.js LTS otomatik kuruluyor...
  winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
  echo.
  echo  [OK] Kurulum tamamlandiysa lutfen bu dosyayi kapatip TEKRAR acin.
  pause
  exit /b
)

set "APP_DIR=%LOCALAPPDATA%\KochanNetPulse"
set "ZIP_URL=https://github.com/melihkochan/networkstats/archive/refs/heads/main.zip"
set "ZIP_PATH=%TEMP%\kochan-netpulse.zip"

if not exist "%APP_DIR%\server\index.js" (
  echo  [*] Kochan NetPulse yerel ajani indiriliyor...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri '%ZIP_URL%' -OutFile '%ZIP_PATH%'; Expand-Archive -Path '%ZIP_PATH%' -DestinationPath '%TEMP%\kochan_extract' -Force; if (Test-Path '%APP_DIR%') { Remove-Item '%APP_DIR%' -Recurse -Force }; Move-Item '%TEMP%\kochan_extract\networkstats-main' '%APP_DIR%'; Remove-Item '%ZIP_PATH%' -Force -ErrorAction SilentlyContinue; Remove-Item '%TEMP%\kochan_extract' -Recurse -Force -ErrorAction SilentlyContinue"
)

cd /d "%APP_DIR%"
if not exist "node_modules\express" (
  echo  [*] Gerekli sunucu paketleri yukleniyor (sadece bir kez, ~10 sn)...
  call npm install --omit=dev
)

echo.
echo  [OK] Yerel Ajan baslatildi: http://127.0.0.1:3845
echo  [*] Simdi tarayicinizdaki Kochan NetPulse (Vercel) sekmesine donun;
echo      "Tam Mod Aktif" otomatik olarak acilacaktir!
echo  [*] Bu pencere acik kaldigi surece modem, Wi-Fi ve cihaz taramalari calisir.
echo.
node server/index.js
pause

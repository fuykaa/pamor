@echo off
rem Menjalankan Latihan Otak. Kalau server sudah jalan, cukup buka browser.
title Latihan Otak - tutup jendela ini untuk berhenti
cd /d "%~dp0"
powershell -NoProfile -Command "if (Get-NetTCPConnection -State Listen -LocalPort 5199 -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 (
  start "" http://localhost:5199/
  exit /b 0
)
call npm start
if errorlevel 1 pause

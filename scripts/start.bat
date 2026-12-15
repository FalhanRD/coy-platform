@echo off
title COY Launcher
cd /d "%~dp0\.."

where php >nul 2>nul
if errorlevel 1 (
  echo [ERROR] PHP tidak ditemukan di PATH.
  echo Install Laragon atau XAMPP, atau tambahkan folder php.exe ke PATH Windows.
  pause
  exit /b 1
)

@REM  if you have not Installed a xampp or laragon, just use manual php download or run with manually with: (guide below)
echo Memeriksa compiler (opsional, untuk Try it Yourself dan soal coding)...
where javac  >nul 2>nul || echo  - javac tidak ditemukan: Java memakai simulasi lokal
where python >nul 2>nul || echo  - python tidak ditemukan: Python memakai simulasi lokal
where g++    >nul 2>nul || echo  - g++ tidak ditemukan: C++ memakai simulasi lokal
echo.

echo Menyalakan server di http://localhost:8000 ...
start "COY Server (tutup jendela ini untuk berhenti)" /min php -S localhost:8000 -t public public/index.php

ping -n 3 127.0.0.1 >nul
start "" "http://localhost:8000/home"

echo Server berjalan di jendela "COY Server" (diminimalkan di taskbar).
echo Tutup jendela tersebut untuk menghentikan server.
ping -n 6 127.0.0.1 >nul

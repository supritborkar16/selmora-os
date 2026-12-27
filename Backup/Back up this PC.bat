@echo off
title Selmora backup
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0backup.ps1"
pause

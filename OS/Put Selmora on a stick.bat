@echo off
title Selmora on a stick
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0write-stick.ps1"
pause

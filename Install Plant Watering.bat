@echo off
title Install Plant Watering
rem Installs or updates Plant Watering. You can send this one file to anyone:
rem it downloads the app from GitHub and Node.js from nodejs.org by itself.

rem Where the installer is published on GitHub.
set "INSTALLER_URL=https://raw.githubusercontent.com/Eclayeser/Watering-Plants/main/install.ps1"

if exist "%~dp0install.ps1" goto local
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072; $ProgressPreference = 'SilentlyContinue'; iex (irm '%INSTALLER_URL%')"
goto end

:local
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"

:end
echo.
pause

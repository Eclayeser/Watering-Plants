@echo off
title Plant Watering
cd /d "%~dp0"

rem Use the Node.js that the installer put in this folder, else one installed on this PC,
rem else download it from nodejs.org (once).
set "NODE=%~dp0runtime\node\node.exe"
if exist "%NODE%" goto run

set "NODE=node"
where node >nul 2>nul
if errorlevel 1 goto getnode
node -e "process.exit(parseInt(process.versions.node) >= 18 ? 0 : 1)" >nul 2>nul
if not errorlevel 1 goto run

:getnode
echo.
echo   Plant Watering needs Node.js to run. Downloading it now (only needed once).
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\get-node.ps1"
set "NODE=%~dp0runtime\node\node.exe"
if exist "%NODE%" goto run
echo.
echo   Plant Watering cannot start without Node.js. Please try again when you are online.
echo.
pause
exit /b 1

:run
"%NODE%" server.js %*
if errorlevel 1 (
  echo.
  echo   Plant Watering could not start. The message above says why.
  echo.
  pause
)

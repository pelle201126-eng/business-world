@echo off
cd /d "%~dp0"
title Publicera Business World
if not exist package.json (
  echo Packa upp zip-filen forst. Kor sedan Publicera.bat i den uppackade mappen.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js saknas. Installera LTS-versionen fran https://nodejs.org och kor filen igen.
  pause
  exit /b 1
)
echo [1/3] Hamtar det som behovs...
call npm install --no-audit --no-fund
if errorlevel 1 goto fel
echo [2/3] Logga in pa Cloudflare i webblasaren som oppnas...
call npx wrangler login
if errorlevel 1 goto fel
echo [3/3] Lagger ut spelet...
call npm run deploy
if errorlevel 1 goto fel
echo.
echo Klart. Adressen ovan som slutar pa workers.dev ar spelets lank.
pause
exit /b 0
:fel
echo.
echo Nagot gick fel. Kopiera texten ovan och skicka den till Claude.
pause
exit /b 1

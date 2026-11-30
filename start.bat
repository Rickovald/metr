@echo off
REM Metr 2 — запуск в один клик (Windows). Нужен установленный Node.js (https://nodejs.org).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [Metr] Node.js не найден. Установите LTS с https://nodejs.org и запустите снова.
  pause
  exit /b 1
)
if not exist node_modules (
  echo [Metr] Первый запуск: ставлю зависимости...
  call npm install
  if errorlevel 1 ( echo [Metr] npm install не удался. & pause & exit /b 1 )
)
echo [Metr] Запускаю. Браузер откроется на http://localhost:5173
echo [Metr] Микрофон работает только на localhost (здесь всё ок). Закрыть — Ctrl+C.
call npm start
pause

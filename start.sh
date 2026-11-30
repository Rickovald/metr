#!/usr/bin/env bash
# Metr 2 — запуск в один клик (macOS/Linux). Нужен установленный Node.js (https://nodejs.org).
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "[Metr] Node.js не найден. Установите LTS с https://nodejs.org и запустите снова."
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "[Metr] Первый запуск: ставлю зависимости..."
  npm install
fi
echo "[Metr] Запускаю. Браузер откроется на http://localhost:5173"
echo "[Metr] Микрофон работает только на localhost (здесь всё ок). Закрыть — Ctrl+C."
npm start

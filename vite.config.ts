import { defineConfig } from 'vite';
import { onsetWorkletPlugin } from './vite.onset-plugin';

// Минимальное объявление, чтобы не тянуть @types/node ради одной env-переменной.
declare const process: { env: Record<string, string | undefined> };

// В прод-сборке вырезаем console/debugger; в dev оставляем для отладки.
export default defineConfig(({ command }) => ({
  // Локально и для single-file — относительный путь. Для GitHub Pages workflow выставляет
  // BASE_PATH=/metr/ (имя репозитория), чтобы ассеты грузились с username.github.io/metr/.
  base: process.env.BASE_PATH || './',
  plugins: [onsetWorkletPlugin()],
  server: { open: true },
  build: { target: 'es2022', sourcemap: true },
  esbuild: command === 'build' ? { drop: ['console', 'debugger'] } : {},
}));

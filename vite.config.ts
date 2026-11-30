import { defineConfig } from 'vite';
import { onsetWorkletPlugin } from './vite.onset-plugin';

// В прод-сборке вырезаем console/debugger; в dev оставляем для отладки.
export default defineConfig(({ command }) => ({
  base: './',
  plugins: [onsetWorkletPlugin()],
  server: { open: true },
  build: { target: 'es2022', sourcemap: true },
  esbuild: command === 'build' ? { drop: ['console', 'debugger'] } : {},
}));

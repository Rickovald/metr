import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { onsetWorkletPlugin } from './vite.onset-plugin';

// Самодостаточный один HTML-файл для раздачи/запуска у людей. Прод: без console/debugger и sourcemap.
export default defineConfig({
  plugins: [onsetWorkletPlugin(), viteSingleFile()],
  build: { outDir: 'dist-single', target: 'es2022', sourcemap: false },
  esbuild: { drop: ['console', 'debugger'] },
});

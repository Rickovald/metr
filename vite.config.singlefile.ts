import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { onsetWorkletPlugin } from './vite.onset-plugin';

export default defineConfig({
  plugins: [onsetWorkletPlugin(), viteSingleFile()],
  build: { outDir: 'dist-single', target: 'es2022', sourcemap: false },
});

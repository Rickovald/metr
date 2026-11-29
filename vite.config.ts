import { defineConfig } from 'vite';
import { onsetWorkletPlugin } from './vite.onset-plugin';

export default defineConfig({
  base: './',
  plugins: [onsetWorkletPlugin()],
  build: { target: 'es2022', sourcemap: true },
});

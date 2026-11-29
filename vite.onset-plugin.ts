import { build } from 'esbuild';
import type { Plugin } from 'vite';

/** Собирает AudioWorklet (onset.worklet.ts + onset-core) в строку-модуль `virtual:onset-worklet`. */
export function onsetWorkletPlugin(): Plugin {
  const VID = 'virtual:onset-worklet';
  const RESOLVED = '\0' + VID;
  return {
    name: 'metr-onset-worklet',
    resolveId(id) { return id === VID ? RESOLVED : null; },
    async load(id) {
      if (id !== RESOLVED) return null;
      const res = await build({
        entryPoints: ['src/audio/input/onset.worklet.ts'],
        bundle: true, format: 'iife', target: 'es2022', write: false, minify: true,
      });
      const code = res.outputFiles?.[0]?.text ?? '';
      return `export default ${JSON.stringify(code)};`;
    },
  };
}

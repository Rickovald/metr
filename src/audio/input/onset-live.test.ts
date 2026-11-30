/**
 * Живой прогон детектора по реальным записям (фикстуры WAV + JSON из функции «Запись для анализа»).
 * Если фикстур нет — тест пропускается. Кладите пары в ./fixtures (см. README там же).
 * Файл исключён из tsc-проверки (использует node-модули); гоняется vitest'ом в node.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OnsetDetector } from './onset-core';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const HOP = 128;
const TOL = 0.06; // ±60 мс окно близости

interface Capture {
  sampleRate: number; audioStartCtxTime: number; outputLatencySec: number;
  expected: Array<{ time: number }>;
  onsets: Array<{ time: number; peakDb?: number }>;
  results: Array<{ kind: string }>;
}

/** Минимальный парсер 16-бит PCM WAV (моно/стерео) → {samples (канал 0), sampleRate}. */
function decodeWav(u8) {
  const u = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 12, sampleRate = 48000, channels = 1, bits = 16, dataOff = 44, dataLen = u8.length - 44;
  while (p + 8 <= u8.length) {
    const id = String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]);
    const sz = u.getUint32(p + 4, true);
    if (id === 'fmt ') { channels = u.getUint16(p + 10, true); sampleRate = u.getUint32(p + 12, true); bits = u.getUint16(p + 22, true); }
    else if (id === 'data') { dataOff = p + 8; dataLen = sz; break; }
    p += 8 + sz + (sz & 1);
  }
  const bytes = bits >> 3; const frames = Math.floor(dataLen / (bytes * Math.max(1, channels)));
  const out = new Float32Array(frames); const FULL = 0x8000;
  for (let i = 0; i < frames; i++) out[i] = u.getInt16(dataOff + i * bytes * channels, true) / FULL;
  return { samples: out, sampleRate };
}

function detect(sig, sr) {
  const det = new OnsetDetector(sr, 1); const out = [];
  for (let i = 0; i < sig.length; i += HOP) for (const o of det.process(sig.subarray(i, Math.min(i + HOP, sig.length)), i / sr)) out.push(o.time);
  return out;
}

const pairs = existsSync(FIX)
  ? readdirSync(FIX).filter((f) => f.endsWith('.json')).map((j) => j.slice(0, -5)).filter((n) => existsSync(join(FIX, `${n}.wav`)))
  : [];

describe('живой прогон детектора по фикстурам', () => {
  if (pairs.length === 0) {
    it('нет фикстур — пропуск (положите WAV+JSON в ./fixtures)', () => { expect(true).toBe(true); });
    return;
  }
  const nearest = (t, arr) => arr.reduce((m, x) => Math.min(m, Math.abs(x - t)), Infinity);
  for (const name of pairs) {
    it(`фикстура ${name}: детектор воспроизводит атаки и покрывает ожидаемые ноты`, () => {
      const cap = JSON.parse(readFileSync(join(FIX, `${name}.json`), 'utf-8')) as Capture;
      const { samples, sampleRate } = decodeWav(readFileSync(join(FIX, `${name}.wav`)));
      const offline = detect(samples, sampleRate);                       // времена в шкале WAV (сек от начала записи)
      const expWav = cap.expected.map((e) => e.time - cap.audioStartCtxTime); // ctx → WAV
      const covered = expWav.filter((t) => nearest(t, offline) <= TOL).length;
      const recall = expWav.length ? covered / expWav.length : 1;
      console.log(`LIVE ${name}: sr=${sampleRate} аудио=${(samples.length / sampleRate).toFixed(1)}c ` +
        `ожид=${expWav.length} офлайн-атак=${offline.length} лайв-атак=${cap.onsets.length} ` +
        `покрытие ожид=${(recall * 100).toFixed(0)}%`);
      if (cap.onsets.length > 0) expect(offline.length).toBeGreaterThanOrEqual(Math.floor(cap.onsets.length * 0.6));
      expect(recall).toBeGreaterThanOrEqual(0.5);
    });
  }
});

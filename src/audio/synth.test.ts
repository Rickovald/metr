import { describe, it, expect } from 'vitest';
import { levelGain, renderBeep, monoMix, trimTo, normalizePeak } from './synth';
import { decodeClickLayers, CLICK_SAMPLE_RATE } from './click-sample';
import { SOUND } from '../config/constants';

describe('levelGain', () => {
  it('0 → тишина, 5 → 1.0 (0 дБ)', () => {
    expect(levelGain(0)).toBe(0);
    expect(levelGain(5)).toBeCloseTo(1, 6);
  });
  it('+6 дБ на уровень (≈ ×2 по амплитуде)', () => {
    expect(levelGain(5) / levelGain(4)).toBeCloseTo(2, 2);
    expect(levelGain(2) / levelGain(1)).toBeCloseTo(2, 2);
  });
  it('монотонно растёт', () => {
    for (let L = 1; L < 5; L++) expect(levelGain(L + 1)).toBeGreaterThan(levelGain(L));
  });
});

describe('renderBeep', () => {
  it('длина по длительности, пик ≤ 1, без NaN', () => {
    const sr = 48000;
    const b = renderBeep(1000, 40, sr);
    expect(b.length).toBe(Math.floor(0.04 * sr));
    let peak = 0, nan = false;
    for (const x of b) { if (Number.isNaN(x)) nan = true; peak = Math.max(peak, Math.abs(x)); }
    expect(nan).toBe(false);
    expect(peak).toBeLessThanOrEqual(1.0001);
    expect(peak).toBeGreaterThan(0.5);
  });
  it('5 бипов различимы по частоте (разная энергия в первых отсчётах)', () => {
    const sr = 48000;
    const sig = SOUND.VOICES.map((v) => renderBeep(v.freq, 20, sr));
    const firsts = sig.map((s) => s[5] ?? 0);
    const uniq = new Set(firsts.map((x) => x.toFixed(4)));
    expect(uniq.size).toBe(SOUND.VOICES.length);
  });
});

describe('обработка сэмпла', () => {
  it('monoMix усредняет каналы', () => {
    const l = new Float32Array([1, 0, -1]);
    const r = new Float32Array([0, 0, 1]);
    expect(Array.from(monoMix([l, r]))).toEqual([0.5, 0, 0]);
  });
  it('trimTo обрезает по секундам', () => {
    const buf = new Float32Array(100);
    expect(trimTo(buf, 10, 5).length).toBe(50); // 10*5
  });
  it('normalizePeak приводит пик к цели', () => {
    const buf = new Float32Array([0.25, -0.5, 0.1]);
    const n = normalizePeak(buf, 0.98);
    let peak = 0;
    for (const x of n) peak = Math.max(peak, Math.abs(x));
    expect(peak).toBeCloseTo(0.98, 6);
  });
});


describe('GP-клик (велосити-слои)', () => {
  it('декодируется в 5 вменяемых слоёв динамики', () => {
    const layers = decodeClickLayers();
    expect(layers.length).toBe(5);
    for (const s of layers) {
      expect(s).toBeInstanceOf(Float32Array);
      const ms = (s.length / CLICK_SAMPLE_RATE) * 1000;
      expect(ms).toBeGreaterThan(40);
      expect(ms).toBeLessThan(300);
      let peak = 0, nan = false;
      for (const x of s) { if (Number.isNaN(x)) nan = true; peak = Math.max(peak, Math.abs(x)); }
      expect(nan).toBe(false);
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThanOrEqual(1.0001);
    }
  });
});

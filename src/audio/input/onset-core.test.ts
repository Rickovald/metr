import { describe, it, expect } from 'vitest';
import { OnsetDetector, type Onset } from './onset-core';

const SR = 48000;
const HOP = 128;

/** Прогнать весь сигнал через детектор блоками по HOP. */
function run(signal: Float32Array, sens = 1): Onset[] {
  const det = new OnsetDetector(SR, sens);
  const out: Onset[] = [];
  for (let i = 0; i < signal.length; i += HOP) {
    const block = signal.subarray(i, Math.min(i + HOP, signal.length));
    for (const o of det.process(block, i / SR)) out.push(o);
  }
  return out;
}

function silence(sec: number): Float32Array { return new Float32Array(Math.round(sec * SR)); }

function tone(freq: number, sec: number, amp = 0.3): Float32Array {
  const n = Math.round(sec * SR); const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR);
  return a;
}

function pluck(freq: number, sec: number, amp = 0.5): Float32Array {
  const n = Math.round(sec * SR); const a = new Float32Array(n);
  const fade = Math.round(0.01 * SR); // плавный спад в конце, без разрыва
  for (let i = 0; i < n; i++) {
    const env = Math.exp(-i / (0.08 * SR));
    const rel = i > n - fade ? (n - i) / fade : 1;
    a[i] = amp * env * rel * Math.sin((2 * Math.PI * freq * i) / SR);
  }
  return a;
}

function concat(parts: Float32Array[]): Float32Array {
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Float32Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}


function clip(a: Float32Array, lim = 1): Float32Array {
  const o = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) { const v = a[i]!; o[i] = v > lim ? lim : v < -lim ? -lim : v; }
  return o;
}
/** Громкая плотная игра: непрерывный тон со сменой нот без пауз (легато/гаммы). */
function loudLegato(amp: number, clipLim = 1): Float32Array {
  const freqs = [196, 220, 247, 262, 294, 330, 349, 392];
  return clip(concat([silence(0.2), ...freqs.map((f) => tone(f, 0.25, amp))]), clipLim);
}

describe('OnsetDetector', () => {
  it('серия щипков → по одной атаке на щипок', () => {
    const parts = [silence(0.3)];
    for (let k = 0; k < 6; k++) { parts.push(pluck(330, 0.18)); parts.push(silence(0.32)); }
    const onsets = run(concat(parts));
    expect(onsets.length).toBeGreaterThanOrEqual(5);
    expect(onsets.length).toBeLessThanOrEqual(7);
  });

  it('ровный сустейн → одна атака, а не поток', () => {
    const onsets = run(concat([silence(0.3), tone(440, 1.5)]));
    expect(onsets.length).toBeGreaterThanOrEqual(1);
    expect(onsets.length).toBeLessThanOrEqual(2); // ключевое: сустейн не детектится повторно
  });

  it('легато (смена высоты без пауз) → атака на каждую ноту, не десятки', () => {
    const freqs = [330, 392, 440, 494, 523, 587];
    const onsets = run(concat([silence(0.3), ...freqs.map((f) => tone(f, 0.3))]));
    expect(onsets.length).toBeGreaterThanOrEqual(5);
    expect(onsets.length).toBeLessThanOrEqual(9); // не «весь плотный звук как удары»
  });

  it('тихий шум → почти нет ложных', () => {
    const n = Math.round(2 * SR); const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * 0.003; // ниже FLOOR
    const onsets = run(a);
    expect(onsets.length).toBeLessThanOrEqual(2);
  });

  it('ГРОМКАЯ плотная игра (легато на большой громкости) → ловит атаки, не глохнет', () => {
    // регрессия: при плотном громком звуке детектор обязан выдавать атаки (а не ноль)
    const onsets = run(loudLegato(0.9));
    expect(onsets.length).toBeGreaterThanOrEqual(5);
    expect(onsets.length).toBeLessThanOrEqual(11);
  });

  it('громкая игра с клиппингом → всё равно ловит атаки', () => {
    const onsets = run(loudLegato(1.6, 1));
    expect(onsets.length).toBeGreaterThanOrEqual(5);
    expect(onsets.length).toBeLessThanOrEqual(11);
  });

  it('держащаяся громкая клиппованная нота → не «пулемёт»', () => {
    const onsets = run(clip(concat([silence(0.2), tone(110, 1.5, 1.6)]), 1));
    expect(onsets.length).toBeLessThanOrEqual(3);
  });

  it('рефрактер контролирует мин. расстояние между атаками (адаптивно под сетку)', () => {
    // два чётких щипка в 150 мс: при коротком рефрактере — две атаки, при длинном вторая давится
    const sig = concat([silence(0.3), pluck(330, 0.1), silence(0.05), pluck(330, 0.4)]);
    const near = new OnsetDetector(SR, 3);
    const out1: Onset[] = [];
    for (let i = 0; i < sig.length; i += HOP) for (const o of near.process(sig.subarray(i, Math.min(i + HOP, sig.length)), i / SR)) out1.push(o);
    expect(out1.length).toBeGreaterThanOrEqual(2);

    const far = new OnsetDetector(SR, 3);
    far.setRefractory(300); // как для медленной сетки — вторая атака внутри окна давится
    const out2: Onset[] = [];
    for (let i = 0; i < sig.length; i += HOP) for (const o of far.process(sig.subarray(i, Math.min(i + HOP, sig.length)), i / SR)) out2.push(o);
    expect(out2.length).toBe(1);
  });

  it('звенящая нота с колебанием амплитуды → длинный рефрактер не дробит её', () => {
    // имитация открытой ноты: биения двух расстроенных партиалов + медленная атака, 0.6с
    const n = Math.round(0.6 * SR); const a = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / (0.05 * SR)) * Math.exp(-i / (0.9 * SR));
      a[i] = 0.5 * env * (Math.sin(2 * Math.PI * 220 * i / SR) + Math.sin(2 * Math.PI * 223 * i / SR));
    }
    const sig = concat([silence(0.3), a]);
    const det = new OnsetDetector(SR, 2);
    det.setRefractory(400);
    const out: Onset[] = [];
    for (let i = 0; i < sig.length; i += HOP) for (const o of det.process(sig.subarray(i, Math.min(i + HOP, sig.length)), i / SR)) out.push(o);
    expect(out.length).toBeLessThanOrEqual(2); // одна нота — не «пулемёт» из биений
  });
});

import { describe, it, expect } from 'vitest';
import { serializeClick, parseClick, type ClickFile } from './io';
import { defaultPattern, putNote, SAMPLE_VOICE, type Pattern } from './pattern';

describe('serialize/parse click — roundtrip', () => {
  it('туда-обратно сохраняет паттерн', () => {
    const p = defaultPattern();
    p.notes = putNote(p.notes, { tick: 12, voice: 2, level: 3, grid: '1/8' });
    const file = serializeClick(p);
    const res = parseClick(file);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pattern.notes).toHaveLength(2);
      expect(res.pattern.bpm).toBe(p.bpm);
      expect(res.pattern.meter).toEqual(p.meter);
    }
  });

  it('сэмпл-голос в файл не пишется', () => {
    const p: Pattern = defaultPattern();
    p.notes = putNote(p.notes, { tick: 0, voice: SAMPLE_VOICE, level: 5, grid: '1/4' });
    const file = serializeClick(p);
    expect(file.notes.some((n) => n.voice === SAMPLE_VOICE)).toBe(false);
  });
});

describe('валидация', () => {
  it('ловит чужой app и kind', () => {
    const res = parseClick({ app: 'x', kind: 'y', version: 1, meter: { num: 4, den: 4 }, notes: [], grid: { duration: '1/4', triplet: false } });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('ловит ноту за тактом', () => {
    const file: ClickFile = {
      app: 'metr', kind: 'click', version: 1, bpm: 120, master: 0.8,
      meter: { num: 4, den: 4 }, grid: { duration: '1/4', triplet: false },
      notes: [{ tick: 999, voice: 0, level: 5, grid: '1/4' }],
    };
    const res = parseClick(file);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.join()).toMatch(/tick вне такта/);
  });

  it('ловит неверный знаменатель', () => {
    const res = parseClick({ app: 'metr', kind: 'click', version: 1, meter: { num: 4, den: 3 }, grid: { duration: '1/4', triplet: false }, notes: [] });
    expect(res.ok).toBe(false);
  });

  it('BPM вне диапазона зажимается', () => {
    const file: ClickFile = {
      app: 'metr', kind: 'click', version: 1, bpm: 9999, master: 0.8,
      meter: { num: 4, den: 4 }, grid: { duration: '1/4', triplet: false }, notes: [],
    };
    const res = parseClick(file);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.pattern.bpm).toBe(300);
  });
});

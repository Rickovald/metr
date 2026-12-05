import { describe, it, expect } from 'vitest';
import { rematch } from './review-match';
import type { Expected } from './matcher';

// Ожидаемые ноты на 0,1,2,3 c; окна ±0.05/0.1/0.2, capture ±0.5 (полшага).
function exp(times: number[]): Array<Omit<Expected, 'id'>> {
  return times.map((t, i) => ({
    time: t,
    w: { exact: 0.05, close: 0.1, edge: 0.2, capture: 0.5 },
    stepSec: 1,
    level: 0,
    dynTol: 1,
    meta: { lap: 0, segIndex: 0, barInSeg: 0, noteTick: i },
  }));
}

describe('rematch (разбор)', () => {
  it('точные попадания по всем нотам', () => {
    const r = rematch(exp([0, 1, 2, 3]), [0, 1, 2, 3]);
    expect(r.verdicts.map((v) => v.kind)).toEqual(['hit', 'hit', 'hit', 'hit']);
    expect(r.verdicts.every((v) => v.klass === 'exact')).toBe(true);
    expect(r.missed).toEqual([false, false, false, false]);
  });

  it('класс по величине отклонения', () => {
    const r = rematch(exp([0, 1, 2, 3]), [0.03, 1.08, 2.15, 3.0]);
    expect(r.verdicts.map((v) => v.klass)).toEqual(['exact', 'close', 'edge', 'exact']);
    expect(r.verdicts[1]!.devMs).toBeCloseTo(80, 3);
  });

  it('пропуск — нота без онсета в окне', () => {
    const r = rematch(exp([0, 1, 2, 3]), [0, 2, 3]); // пропущена нота на 1 c
    expect(r.missed).toEqual([false, true, false, false]);
    expect(r.verdicts.map((v) => v.kind)).toEqual(['hit', 'hit', 'hit']);
  });

  it('лишний — онсет вне любого окна', () => {
    const r = rematch(exp([0, 1, 2, 3]), [0, 0.5, 1, 2, 3]); // 0.5 c — ровно на границе capture
    const extras = r.verdicts.filter((v) => v.kind === 'extra').length;
    expect(extras).toBe(1);
  });

  it('несортированные онсеты сопоставляются корректно (вердикт по исходному индексу)', () => {
    const r = rematch(exp([0, 1, 2, 3]), [3, 0, 2, 1]);
    expect(r.verdicts.map((v) => v.kind)).toEqual(['hit', 'hit', 'hit', 'hit']);
    expect(r.missed.every((m) => !m)).toBe(true);
  });

  it('ближайшая нота забирает онсет (один онсет — одна нота)', () => {
    const r = rematch(exp([0, 1]), [0.1]); // ближе к 0
    expect(r.verdicts[0]!.kind).toBe('hit');
    expect(r.missed).toEqual([false, true]);
  });
});

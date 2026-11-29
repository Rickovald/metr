import { describe, it, expect } from 'vitest';
import { secPerTick, buildLookup, audioTimeOf, tickAt, rebaseTempo, floorMod } from './timing';
import type { LoopSchedule } from './types';

describe('secPerTick', () => {
  it('120 BPM, 24 PPQ', () => {
    expect(secPerTick(120, 24)).toBeCloseTo(60 / 2880, 12);
  });
});

describe('buildLookup', () => {
  it('раскладывает события по тикам', () => {
    const s: LoopSchedule<string> = {
      loopTicks: 96, ppqn: 24,
      events: [{ tick: 0, payload: 'a' }, { tick: 0, payload: 'b' }, { tick: 48, payload: 'c' }],
    };
    const t = buildLookup(s);
    expect(t[0]).toEqual(['a', 'b']);
    expect(t[48]).toEqual(['c']);
    expect(t[24]).toEqual([]);
    expect(t).toHaveLength(96);
  });
});

describe('audioTimeOf / tickAt — обратные', () => {
  const ref = { refTick: 0, refTime: 10, bpm: 120, ppqn: 24 };
  it('tick48 через 1 с после refTime при 120', () => {
    expect(audioTimeOf(48, ref)).toBeCloseTo(11, 10);
    expect(tickAt(11, ref)).toBeCloseTo(48, 10);
  });
});

describe('rebaseTempo — непрерывность', () => {
  it('время nextTick сохраняется при смене BPM', () => {
    const ref = { refTick: 0, refTime: 5, bpm: 120, ppqn: 24 };
    const nextTick = 30;
    const before = audioTimeOf(nextTick, ref);
    const r2 = rebaseTempo(ref, nextTick, 200);
    expect(audioTimeOf(nextTick, r2)).toBeCloseTo(before, 12); // стык без разрыва
    expect(r2.bpm).toBe(200);
    // следующий тик уже в новом темпе
    expect(audioTimeOf(nextTick + 1, r2) - before).toBeCloseTo(secPerTick(200, 24), 12);
  });
});

describe('floorMod', () => {
  it('положительный остаток', () => {
    expect(floorMod(-1, 96)).toBe(95);
    expect(floorMod(100, 96)).toBe(4);
  });
});

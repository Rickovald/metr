import { describe, it, expect } from 'vitest';
import { windows, classify, dynClass, preset, presets } from './strictness';
import { Matcher, type SegPos } from './matcher';
import { buildReport } from './report';

const pos = (noteTick: number): SegPos => ({ lap: 0, segIndex: 0, barInSeg: 0, noteTick });

describe('strictness', () => {
  it('окна = доли шага, не уже 3 мс', () => {
    const w = windows(preset(1), 0.5, 1); // stepSec 0.5 c, учитель музыкалки
    expect(w.exact).toBeCloseTo(0.06, 6); // 0.12*0.5
    expect(w.edge).toBeCloseTo(0.20, 6);
    const tiny = windows(preset(4), 0.01, 1); // Флетчер, шаг 10мс → окна < 3мс зажимаются
    expect(tiny.exact).toBeCloseTo(0.003, 6);
  });
  it('окно не шире половины до соседа (maxSec)', () => {
    const w = windows(preset(0), 1.0, 0.1); // maxSec 0.1
    expect(w.edge).toBe(0.1);
  });
  it('classify', () => {
    const w = { exact: 0.02, close: 0.05, edge: 0.1 };
    expect(classify(0.01, w)).toBe('exact');
    expect(classify(0.04, w)).toBe('close');
    expect(classify(0.08, w)).toBe('edge');
    expect(classify(0.2, w)).toBe(null);
  });
  it('dynClass', () => {
    expect(dynClass(3, 3, 1)).toBe('ok');
    expect(dynClass(1, 3, 1)).toBe('low');
    expect(dynClass(5, 3, 1)).toBe('high');
  });
  it('5 пресетов', () => { expect(presets()).toHaveLength(5); });
});

describe('Matcher', () => {
  const w = { exact: 0.02, close: 0.05, edge: 0.1 };
  function addNote(m: Matcher, time: number, tick: number, level = 0): number {
    return m.addExpected({ time, w, stepSec: 0.25, level, dynTol: 1, meta: pos(tick) });
  }

  it('точное/близкое/на грани/лишний/пропуск', () => {
    const m = new Matcher();
    addNote(m, 1.0, 0); addNote(m, 2.0, 24);
    expect(m.onHit(1.005).klass).toBe('exact'); // dev +5мс
    expect(m.onHit(2.04).klass).toBe('close'); // dev +40мс
    expect(m.onHit(5.0).kind).toBe('extra'); // вне всех окон
    const miss = m.collectMisses(10); // нота 2.0 уже сопоставлена; ничего не осталось
    expect(miss).toHaveLength(0);
  });

  it('опоздавшая нота в пределах capture → «на грани», а не пропуск+лишний', () => {
    const wc = { exact: 0.02, close: 0.05, edge: 0.07, capture: 0.083 };
    const m = new Matcher();
    m.addExpected({ time: 1.0, w: wc, stepSec: 0.167, level: 0, dynTol: 1, meta: pos(0) });
    const r = m.onHit(1.08); // 80мс позже: вне edge(70мс), но внутри capture(83мс)
    expect(r.kind).toBe('hit');
    expect(r.klass).toBe('edge');
    expect(m.collectMisses(10)).toHaveLength(0); // нота сопоставлена, не пропуск
  });

  it('нота вне capture → пропуск + лишний удар', () => {
    const wc = { exact: 0.02, close: 0.05, edge: 0.07, capture: 0.083 };
    const m = new Matcher();
    m.addExpected({ time: 1.0, w: wc, stepSec: 0.167, level: 0, dynTol: 1, meta: pos(0) });
    expect(m.onHit(1.2).kind).toBe('extra'); // 200мс — вне capture
    expect(m.collectMisses(10)[0]!.kind).toBe('miss');
  });

  it('пропуск, если окно закрылось без удара', () => {
    const m = new Matcher();
    addNote(m, 1.0, 0);
    const miss = m.collectMisses(2.0);
    expect(miss).toHaveLength(1);
    expect(miss[0]!.kind).toBe('miss');
  });

  it('знак отклонения: раньше = отрицательное', () => {
    const m = new Matcher();
    addNote(m, 1.0, 0);
    const r = m.onHit(0.98); // на 20мс раньше
    expect(r.devSec).toBeCloseTo(-0.02, 6);
    expect(r.devFrac).toBeCloseTo(-0.08, 6); // -0.02/0.25
  });

  it('динамика проверяется при level>0 и наличии пика', () => {
    const m = new Matcher();
    addNote(m, 1.0, 0, 3);
    expect(m.onHit(1.0, 5).dyn).toBe('high');
    const m2 = new Matcher();
    addNote(m2, 1.0, 0, 0); // «любая» → не проверяется
    expect(m2.onHit(1.0, 5).dyn).toBeUndefined();
  });
});

describe('buildReport', () => {
  it('агрегаты по сегменту и итогам', () => {
    const m = new Matcher();
    const w = { exact: 0.02, close: 0.05, edge: 0.1 };
    m.addExpected({ time: 1.0, w, stepSec: 0.25, level: 0, dynTol: 1, meta: pos(0) });
    m.addExpected({ time: 2.0, w, stepSec: 0.25, level: 0, dynTol: 1, meta: pos(24) });
    m.onHit(1.01); // exact
    m.onHit(3.0); // extra
    m.collectMisses(10); // нота 2.0 → miss
    const rep = buildReport(m.results());
    expect(rep.totals.exact).toBe(1);
    expect(rep.totals.miss).toBe(1);
    expect(rep.totals.extra).toBe(1);
    expect(rep.totals.notes).toBe(2);
    expect(rep.totals.hitRate).toBeCloseTo(0.5, 6);
  });
});

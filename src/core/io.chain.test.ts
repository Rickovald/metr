import { describe, it, expect } from 'vitest';
import {
  serializeTarget, parseTarget, serializeChain, parseChain, makeChainBundle,
  type Target,
} from './io';
import { defaultPattern, putNote } from './pattern';
import type { Chain } from './chain';

function target(id: string, name: string): Target {
  const p = defaultPattern();
  p.notes = putNote([], { tick: 0, voice: 0, level: 3, grid: '1/8' });
  return { id, name, pattern: p, tags: [] };
}

describe('target roundtrip', () => {
  it('туда-обратно', () => {
    const t = target('t1', 'Триоли');
    const r = parseTarget(serializeTarget(t));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.target.name).toBe('Триоли');
      expect(r.target.pattern.notes[0]).toMatchObject({ tick: 0, level: 3, voice: 0 });
    }
  });
  it('уровень 0 (любая динамика) допустим', () => {
    const t = target('t2', 'c');
    t.pattern.notes = [{ tick: 0, voice: 0, level: 0, grid: '1/4' }];
    const r = parseTarget(serializeTarget(t));
    expect(r.ok).toBe(true);
  });
});

describe('chain roundtrip + бандл', () => {
  const chain: Chain = {
    id: 'c1', name: 'Разминка',
    segments: [{ target: 't1', bars: 5 }, { target: 't2', bars: 4 }],
    laps: 3, countIn: { on: true, bars: 2 }, segCountIn: { on: false, bars: 1 },
    tempo: { start: 90, everyLaps: 2, delta: 5, max: 130 }, tags: [],
  };

  it('serialize/parse базовой цепочки', () => {
    const r = parseChain(serializeChain(chain));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.chain.segments).toHaveLength(2);
      expect(r.chain.laps).toBe(3);
      expect(r.chain.tempo?.start).toBe(90);
      expect(r.targets).toHaveLength(0);
    }
  });

  it('самодостаточный бандл содержит цели и клик', () => {
    const targets = new Map<string, Target>([['t1', target('t1', 'A')], ['t2', target('t2', 'B')]]);
    const bundle = makeChainBundle(chain, targets, defaultPattern());
    expect(bundle.targets).toHaveLength(2);
    expect(bundle.click).toBeDefined();
    const r = parseChain(bundle);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.targets.map((t) => t.id).sort()).toEqual(['t1', 't2']);
      expect(r.click).not.toBeNull();
    }
  });

  it('ловит битый сегмент', () => {
    const r = parseChain({ app: 'metr', kind: 'chain', version: 1, id: 'x', name: 'x', segments: [{ bars: 2 }], laps: 0, countIn: { on: false, bars: 1 }, tempo: null });
    expect(r.ok).toBe(false);
  });
});

describe('теги (обратная совместимость)', () => {
  it('роундтрип тегов на цели', () => {
    const t = target('t1', 'A'); t.tags = ['tag-warmup', 'tag-x'];
    const r = parseTarget(serializeTarget(t));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.target.tags).toEqual(['tag-warmup', 'tag-x']);
  });
  it('цель без поля tags → []', () => {
    const r = parseTarget({ app: 'metr', kind: 'target', version: 1, id: 't', name: 'A', meter: { num: 4, den: 4 }, grid: { duration: '1/8', triplet: false }, notes: [] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.target.tags).toEqual([]);
  });
  it('роундтрип тегов на цепочке', () => {
    const c: Chain = { id: 'c', name: 'n', segments: [], laps: 0, countIn: { on: false, bars: 1 }, segCountIn: { on: false, bars: 1 }, tempo: null, tags: ['tag-speed'] };
    const r = parseChain(serializeChain(c));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.chain.tags).toEqual(['tag-speed']);
  });
});

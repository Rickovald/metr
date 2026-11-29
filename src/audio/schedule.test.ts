import { describe, it, expect } from 'vitest';
import { groupByTick } from './schedule';
import type { Note } from '../core/pattern';

const n = (tick: number, voice: number): Note => ({ tick, voice, level: 5, grid: '1/4' });

describe('groupByTick', () => {
  it('объединяет голоса одного тика (полифония)', () => {
    const g = groupByTick([n(0, 0), n(0, 2), n(24, 1)]);
    expect(g.get(0)).toHaveLength(2);
    expect(g.get(24)).toHaveLength(1);
    expect(g.size).toBe(2);
  });
});

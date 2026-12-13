import { describe, it, expect } from 'vitest';
import {
  lapBpm, describeIteration, iterationCount, segIterations, countInIterations,
  type Chain, type TempoPlan,
} from './chain';

const seg = (target: string, bars: number) => ({ target, bars });
function chain(partial: Partial<Chain>): Chain {
  return {
    id: 'c', name: 'c', segments: [], laps: 0,
    countIn: { on: false, bars: 1 }, segCountIn: { on: false, bars: 1 }, tempo: null, tags: [], ...partial,
  };
}

describe('lapBpm', () => {
  it('без плана — постоянный', () => {
    expect(lapBpm(null, 120, 5)).toBe(120);
  });
  it('ускорение каждые 2 круга на +5, потолок 140', () => {
    const t: TempoPlan = { start: 120, everyLaps: 2, delta: 5, max: 140 };
    expect(lapBpm(t, 0, 0)).toBe(120);
    expect(lapBpm(t, 0, 1)).toBe(120);
    expect(lapBpm(t, 0, 2)).toBe(125);
    expect(lapBpm(t, 0, 8)).toBe(140); // 120+4*5=140
    expect(lapBpm(t, 0, 20)).toBe(140); // держится на потолке
  });
  it('замедление (delta<0), предел снизу', () => {
    const t: TempoPlan = { start: 120, everyLaps: 1, delta: -10, max: 90 };
    expect(lapBpm(t, 0, 3)).toBe(90); // 120-30=90
    expect(lapBpm(t, 0, 10)).toBe(90); // держится
  });
});

describe('итерации', () => {
  it('count-in + сегменты × круги', () => {
    const c = chain({
      segments: [seg('a', 5), seg('b', 4)], laps: 3,
      countIn: { on: true, bars: 2 },
    });
    expect(countInIterations(c)).toBe(2);
    expect(segIterations(c)).toBe(6); // 3 круга × 2 сегмента
    expect(iterationCount(c)).toBe(8);
  });
  it('бесконечно при laps=0', () => {
    const c = chain({ segments: [seg('a', 4)], laps: 0 });
    expect(segIterations(c)).toBe(null);
    expect(iterationCount(c)).toBe(null);
  });
});

describe('describeIteration', () => {
  const c = chain({
    segments: [seg('a', 5), seg('b', 4)], laps: 2,
    countIn: { on: true, bars: 1 },
    tempo: { start: 100, everyLaps: 1, delta: 10, max: 130 },
  });
  it('итерация 0 — count-in на стартовом темпе', () => {
    const it0 = describeIteration(c, 0, 0);
    expect(it0).toMatchObject({ phase: 'countin', bpm: 100 });
  });
  it('первый сегмент круга 0', () => {
    const it1 = describeIteration(c, 0, 1);
    expect(it1).toMatchObject({ phase: 'seg', lap: 0, segIndex: 0, target: 'a', bars: 5, bpm: 100 });
  });
  it('круг 1 — другой темп', () => {
    // count-in(1) + lap0(2 сегм) → индекс 3 = lap1 seg0
    const it = describeIteration(c, 0, 3);
    expect(it).toMatchObject({ phase: 'seg', lap: 1, segIndex: 0, bpm: 110 });
  });
  it('после последнего круга — null (стоп)', () => {
    // 1 + 2 круга × 2 = 5 итераций (0..4); индекс 5 → null
    expect(describeIteration(c, 0, 5)).toBe(null);
  });
  it('count-in к сегменту: превью перед каждым сегментом', () => {
    const c = chain({ segments: [seg('a', 5), seg('b', 4)], laps: 1, segCountIn: { on: true, bars: 2 } });
    // последовательность: [превью a][seg a][превью b][seg b]
    expect(describeIteration(c, 120, 0)).toMatchObject({ phase: 'segcountin', segIndex: 0, target: 'a', bars: 2 });
    expect(describeIteration(c, 120, 1)).toMatchObject({ phase: 'seg', segIndex: 0, target: 'a', bars: 5 });
    expect(describeIteration(c, 120, 2)).toMatchObject({ phase: 'segcountin', segIndex: 1, target: 'b', bars: 2 });
    expect(describeIteration(c, 120, 3)).toMatchObject({ phase: 'seg', segIndex: 1, target: 'b', bars: 4 });
    expect(describeIteration(c, 120, 4)).toBe(null); // laps=1 закончился
  });

  it('пустая цепочка — сегментов нет', () => {
    expect(describeIteration(chain({ segments: [] }), 120, 0)).toBe(null);
  });
});

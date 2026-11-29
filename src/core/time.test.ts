import { describe, it, expect } from 'vitest';
import {
  stepTicks, beatTicks, barTicks, stepsInBar, cellStartTick, cellTicks,
  tickToCell, gridKey, parseGridKey, secPerTick, tickTime, type Grid, type Meter,
} from './time';

const g = (duration: Grid['duration'], triplet = false): Grid => ({ duration, triplet });

describe('stepTicks — все 8 сеток целые', () => {
  const cases: [Grid, number][] = [
    [g('1/4'), 24], [g('1/8'), 12], [g('1/16'), 6], [g('1/32'), 3],
    [g('1/4', true), 16], [g('1/8', true), 8], [g('1/16', true), 4], [g('1/32', true), 2],
  ];
  it.each(cases)('%o → %i тиков', (grid, ticks) => {
    expect(stepTicks(grid)).toBe(ticks);
    expect(Number.isInteger(stepTicks(grid))).toBe(true);
  });
});

describe('размеры такта', () => {
  it('4/4 = 96 тиков, доля 24', () => {
    expect(beatTicks(4)).toBe(24);
    expect(barTicks({ num: 4, den: 4 })).toBe(96);
  });
  it('7/8 = 84 тика, доля 12', () => {
    expect(beatTicks(8)).toBe(12);
    expect(barTicks({ num: 7, den: 8 })).toBe(84);
  });
  it('6/8 = 72 тика', () => {
    expect(barTicks({ num: 6, den: 8 })).toBe(72);
  });
});

describe('ячейки сетки', () => {
  it('4/4 ×1/8 → 8 ячеек по 12 тиков', () => {
    const m: Meter = { num: 4, den: 4 };
    expect(stepsInBar(m, g('1/8'))).toBe(8);
    expect(cellStartTick(3, g('1/8'))).toBe(36);
    expect(cellTicks(3, m, g('1/8'))).toBe(12);
  });
  it('4/4 ×1/8T → 12 ячеек (триоли)', () => {
    expect(stepsInBar({ num: 4, den: 4 }, g('1/8', true))).toBe(12);
  });
  it('укороченная последняя ячейка: 3/4 ×1/4T', () => {
    const m: Meter = { num: 3, den: 4 }; // 72 тика, шаг 16
    expect(stepsInBar(m, g('1/4', true))).toBe(5); // ceil(72/16)=5
    expect(cellStartTick(4, g('1/4', true))).toBe(64);
    expect(cellTicks(4, m, g('1/4', true))).toBe(8); // 72-64, укорочена вдвое
  });
});

describe('tickToCell — попадание на линию сетки', () => {
  it('тик триоли не попадает на ровную 1/8', () => {
    expect(tickToCell(8, g('1/8'))).toBe(-1); // 8 не кратно 12
    expect(tickToCell(8, g('1/8', true))).toBe(1); // кратно 8 → ячейка 1
    expect(tickToCell(24, g('1/8'))).toBe(2);
  });
});

describe('ключ сетки', () => {
  it('туда-обратно', () => {
    for (const key of ['1/4', '1/8T', '1/16', '1/32T']) {
      expect(gridKey(parseGridKey(key))).toBe(key);
    }
  });
});

describe('время', () => {
  it('120 BPM: тик = 60/(120*24) с', () => {
    expect(secPerTick(120)).toBeCloseTo(60 / 2880, 10);
    expect(tickTime(24, 120)).toBeCloseTo(0.5, 10); // четверть при 120 = 0.5 с
  });
});

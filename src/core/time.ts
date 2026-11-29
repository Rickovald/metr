/**
 * Время и сетка. Чистые функции без браузера.
 * Модель: позиция ноты = тик, PPQ тиков в четверти (TIMING.PPQ).
 * Сетка задаётся двумя переключателями: длительность + тип (ровно/триоль).
 */
import { TIMING, GRID, DURATION_TICKS, GRID_DURATIONS, type GridDuration } from '../config/constants';

export type Denominator = 4 | 8;

export interface Meter {
  num: number; // числитель 1..16
  den: Denominator; // знаменатель 4 или 8
}

export interface Grid {
  duration: GridDuration;
  triplet: boolean;
}

/** Строковый ключ сетки для записи в ноту: '1/8' или '1/8T'. */
export type GridKey = string;

export function gridKey(g: Grid): GridKey {
  return g.triplet ? `${g.duration}T` : g.duration;
}

export function parseGridKey(key: GridKey): Grid {
  const triplet = key.endsWith('T');
  const duration = (triplet ? key.slice(0, -1) : key) as GridDuration;
  if (!GRID_DURATIONS.includes(duration)) {
    throw new Error(`Неизвестная длительность сетки: ${key}`);
  }
  return { duration, triplet };
}

/** Тиков в одном шаге сетки. Для всех 8 сеток — целое при PPQ=24. */
export function stepTicks(g: Grid): number {
  const base = DURATION_TICKS[g.duration];
  if (!g.triplet) return base;
  const t = (base * GRID.TRIPLET_NUM) / GRID.TRIPLET_DEN;
  if (!Number.isInteger(t)) {
    throw new Error(`Нецелый шаг триоли для ${g.duration}: ${t}`);
  }
  return t;
}

/** Тиков в одной доле (по знаменателю размера). den=4 → четверть, den=8 → восьмая. */
export function beatTicks(den: Denominator): number {
  // Четверть = PPQ тиков; доля = (4/den) четверти.
  const QUARTERS_IN_WHOLE = 4;
  return (TIMING.PPQ * QUARTERS_IN_WHOLE) / den;
}

/** Тиков в такте. */
export function barTicks(m: Meter): number {
  return m.num * beatTicks(m.den);
}

/** Число ячеек сетки в такте (последняя может быть укорочена). */
export function stepsInBar(m: Meter, g: Grid): number {
  return Math.ceil(barTicks(m) / stepTicks(g));
}

/** Тик начала ячейки i. */
export function cellStartTick(i: number, g: Grid): number {
  return i * stepTicks(g);
}

/** Ширина ячейки i в тиках (укорочена, если вылезает за такт). */
export function cellTicks(i: number, m: Meter, g: Grid): number {
  const start = cellStartTick(i, g);
  const full = stepTicks(g);
  const end = Math.min(start + full, barTicks(m));
  return Math.max(0, end - start);
}

/** Индекс ячейки, которой принадлежит тик (по текущей сетке), или -1. */
export function tickToCell(tick: number, g: Grid): number {
  const step = stepTicks(g);
  if (tick % step !== 0) return -1; // не попадает на линию текущей сетки
  return tick / step;
}

/** Секунд на тик при данном BPM (BPM всегда по четвертям). */
export function secPerTick(bpm: number): number {
  const SEC_PER_MIN = 60;
  return SEC_PER_MIN / (bpm * TIMING.PPQ);
}

/** Абсолютное время тика от начала петли. */
export function tickTime(tick: number, bpm: number, t0 = 0): number {
  return t0 + tick * secPerTick(bpm);
}

/** Длительность такта в секундах. */
export function barSeconds(m: Meter, bpm: number): number {
  return barTicks(m) * secPerTick(bpm);
}

export function clampBpm(bpm: number): number {
  return Math.min(TIMING.BPM_MAX, Math.max(TIMING.BPM_MIN, bpm));
}

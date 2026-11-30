/** Пресеты строгости и классификация попаданий. Чистые функции. */
import { STRICTNESS } from '../config/constants';

export interface Preset { name: string; exact: number; close: number; edge: number; dynTol: number; }
export interface Windows { exact: number; close: number; edge: number; capture?: number; } // секунды, полуокно (±); capture — жёсткий внешний радиус (полрасстояния до соседа)
export type Klass = 'exact' | 'close' | 'edge';
export type Dyn = 'low' | 'ok' | 'high';

const MS = 1000;

export function presets(): readonly Preset[] { return STRICTNESS.PRESETS; }

export function preset(i: number): Preset {
  const list = STRICTNESS.PRESETS;
  const idx = Math.min(list.length - 1, Math.max(0, i));
  return list[idx]!;
}

/** Полуокна в секундах для ноты с шагом stepSec: доля шага, но не уже MIN и не шире maxSec. */
export function windows(p: Preset, stepSec: number, maxSec: number): Windows {
  const minS = STRICTNESS.MIN_WINDOW_MS / MS;
  const w = (frac: number): number => Math.min(maxSec, Math.max(minS, frac * stepSec));
  return { exact: w(p.exact), close: w(p.close), edge: w(p.edge), capture: maxSec };
}

/** Класс попадания по модулю отклонения, или null если вне окна «на грани». */
export function classify(absDevSec: number, w: Windows): Klass | null {
  if (absDevSec <= w.exact) return 'exact';
  if (absDevSec <= w.close) return 'close';
  if (absDevSec <= w.edge) return 'edge';
  return null;
}

/** Класс динамики: сравнение уровня игрока с ожидаемым (допуск в уровнях). */
export function dynClass(playerLevel: number, expectedLevel: number, tol: number): Dyn {
  const d = playerLevel - expectedLevel;
  if (d < -tol) return 'low';
  if (d > tol) return 'high';
  return 'ok';
}

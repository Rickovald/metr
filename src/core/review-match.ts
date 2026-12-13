/**
 * Офлайн-пересчёт вердиктов для пост-сессионного разбора.
 * Чистая функция: берёт ожидаемые ноты (с окнами) и времена онсетов (в шкале
 * AudioContext, уже со сдвигом-выравниванием) и воспроизводит тот же автомат
 * Matcher, что и в движке, но над готовыми данными. Динамика здесь не считается
 * (для разбора важна тайминговая раскладка, а не громкость).
 */
import { Matcher, type Expected, type Result } from './matcher';
import type { Klass } from './strictness';

const MS = 1000;

export interface OnsetVerdict { kind: 'hit' | 'extra'; klass?: Klass; devMs?: number; }
export interface ReviewMatch {
  verdicts: OnsetVerdict[]; // по индексу входного онсета
  missed: boolean[]; // по индексу ожидаемой ноты: true — пропуск
  results: Result[]; // полный список для отчёта
}

/** Все ожидаемые добавляются разом; онсеты проигрываются по возрастанию времени.
 * Окна capture не перекрываются (полрасстояния до соседа), поэтому результат
 * совпадает с инкрементальным сопоставлением движка. */
export function rematch(expected: Array<Omit<Expected, 'id'>>, onsetTimes: number[]): ReviewMatch {
  const m = new Matcher();
  const idToIdx = new Map<number, number>();
  expected.forEach((e, i) => { idToIdx.set(m.addExpected(e), i); });

  const order = onsetTimes.map((_, i) => i).sort((a, b) => onsetTimes[a]! - onsetTimes[b]!);
  const verdicts: OnsetVerdict[] = new Array(onsetTimes.length);
  for (const i of order) {
    const r = m.onHit(onsetTimes[i]!);
    verdicts[i] = r.kind === 'hit'
      ? { kind: 'hit', klass: r.klass, devMs: (r.devSec ?? 0) * MS }
      : { kind: 'extra' };
  }

  const missed: boolean[] = new Array(expected.length).fill(false);
  for (const r of m.collectMisses(Infinity)) {
    if (r.expectedId === undefined) continue;
    const idx = idToIdx.get(r.expectedId);
    if (idx !== undefined) missed[idx] = true;
  }
  return { verdicts, missed, results: m.results() };
}

/** Чистая математика тайминга планировщиков. Без браузера. */
import type { LoopSchedule } from './types';

const SEC_PER_MIN = 60;

export function secPerTick(bpm: number, ppqn: number): number {
  return SEC_PER_MIN / (bpm * ppqn);
}

/** Привязка tickInLoop → список payload'ов (обычно пустой). O(1) доступ. */
export function buildLookup<P>(s: LoopSchedule<P>): Array<Array<P>> {
  const table: Array<Array<P>> = Array.from({ length: s.loopTicks }, () => []);
  for (const ev of s.events) {
    const slot = table[ev.tick % s.loopTicks];
    if (slot) slot.push(ev.payload);
  }
  return table;
}

/** Опорная точка темпа: от неё линейно считаются времена тиков. */
export interface TempoRef {
  refTick: number;
  refTime: number; // audioTime тика refTick
  bpm: number;
  ppqn: number;
}

export function audioTimeOf(globalTick: number, ref: TempoRef): number {
  return ref.refTime + (globalTick - ref.refTick) * secPerTick(ref.bpm, ref.ppqn);
}

export function tickAt(time: number, ref: TempoRef): number {
  return ref.refTick + (time - ref.refTime) / secPerTick(ref.bpm, ref.ppqn);
}

/**
 * Пересчёт опорной точки при смене BPM так, чтобы уже запланированные тики
 * (< nextTick) сохранили своё время, а новый темп применился со следующего.
 */
export function rebaseTempo(ref: TempoRef, nextTick: number, newBpm: number): TempoRef {
  const timeAtNext = audioTimeOf(nextTick, ref);
  return { refTick: nextTick, refTime: timeAtNext, bpm: newBpm, ppqn: ref.ppqn };
}

/** Остаток с положительным результатом (для дробного tick по модулю петли). */
export function floorMod(x: number, n: number): number {
  return ((x % n) + n) % n;
}

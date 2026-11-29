/** Построение расписания петли из паттерна. Группировка по тикам — чистая. */
import type { Note } from '../core/pattern';

/** Ноты, сгруппированные по тику (для сборки payload из буферов). */
export function groupByTick(notes: Note[]): Map<number, Note[]> {
  const map = new Map<number, Note[]>();
  for (const n of notes) {
    const arr = map.get(n.tick);
    if (arr) arr.push(n);
    else map.set(n.tick, [n]);
  }
  return map;
}

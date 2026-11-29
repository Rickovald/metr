/**
 * Модель паттерна (клик и цель) и операции над нотами. Чистые функции.
 * Позиция ноты — тик. Смена сетки НЕ двигает ноты (они остаются на своих тиках).
 */
import { GRID, LEVEL, TIMING, SOUND, DURATION_TICKS, type GridDuration } from '../config/constants';
import {
  type Meter, type Grid, type GridKey, gridKey, barTicks, beatTicks,
  stepsInBar, cellStartTick,
} from './time';

/** Голос сэмпла идёт сразу после 5 бипов (0..4). */
export const SAMPLE_VOICE = 5;
export const BEEP_VOICES = 5;

export interface Note {
  tick: number;
  voice: number; // 0..4 бипы, 5 сэмпл
  level: number; // 0..5
  grid: GridKey; // сетка, на которой поставлена (для окна попадания у цели)
}

export interface Pattern {
  meter: Meter;
  grid: Grid; // текущая сетка редактирования
  bpm: number;
  master: number;
  notes: Note[];
}

export function findNote(notes: Note[], voice: number, tick: number): Note | undefined {
  return notes.find((n) => n.voice === voice && n.tick === tick);
}

/** Добавить ноту (или заменить уровень существующей на том же тике/голосе). */
export function putNote(notes: Note[], note: Note): Note[] {
  const rest = notes.filter((n) => !(n.voice === note.voice && n.tick === note.tick));
  return [...rest, note].sort((a, b) => a.tick - b.tick || a.voice - b.voice);
}

export function removeNote(notes: Note[], voice: number, tick: number): Note[] {
  return notes.filter((n) => !(n.voice === voice && n.tick === tick));
}

/**
 * Клик по ячейке сетки: нет ноты → поставить (level, текущая сетка);
 * есть нота ровно на этом тике → снять. Возвращает новые notes.
 */
export function toggleCell(
  notes: Note[], voice: number, cellIndex: number, grid: Grid, level: number,
): Note[] {
  const tick = cellStartTick(cellIndex, grid);
  if (findNote(notes, voice, tick)) return removeNote(notes, voice, tick);
  return putNote(notes, { tick, voice, level, grid: gridKey(grid) });
}

export function setLevel(notes: Note[], voice: number, tick: number, level: number): Note[] {
  return notes.map((n) => (n.voice === voice && n.tick === tick ? { ...n, level } : n));
}

/**
 * Авто-голос по секции такта. Крупная бинарная секция → низкий индекс бипа.
 * Триольные позиции (вне бинарной лестницы) — по длительности сетки.
 */
export function autoVoice(tick: number, meter: Meter, grid: Grid): number {
  const bar = barTicks(meter);
  const HALF_DIV = 2;
  const half = bar / HALF_DIV;
  const sec = GRID.SECTION_VOICE;
  if (tick % bar === 0 || tick % half === 0) return sec.bar;
  if (tick % DURATION_TICKS['1/4'] === 0) return sec.quarter;
  if (tick % DURATION_TICKS['1/8'] === 0) return sec.eighth;
  if (tick % DURATION_TICKS['1/16'] === 0) return sec.sixteenth;
  if (tick % DURATION_TICKS['1/32'] === 0) return sec.thirtysecond;
  // триольная позиция — по длительности сетки
  return voiceByDuration(grid.duration);
}

function voiceByDuration(d: GridDuration): number {
  const map: Record<GridDuration, number> = {
    '1/4': GRID.SECTION_VOICE.quarter,
    '1/8': GRID.SECTION_VOICE.eighth,
    '1/16': GRID.SECTION_VOICE.sixteenth,
    '1/32': GRID.SECTION_VOICE.thirtysecond,
  };
  return map[d];
}

/** Расстановка «Доли»: нота на каждой доле, авто-голос, максимальный уровень. */
export function placeBeats(meter: Meter, grid: Grid): Note[] {
  const notes: Note[] = [];
  const bt = beatTicks(meter.den);
  for (let b = 0; b < meter.num; b++) {
    const tick = b * bt;
    notes.push({ tick, voice: autoVoice(tick, meter, grid), level: LEVEL.MAX, grid: gridKey(grid) });
  }
  return notes;
}

/** Расстановка «Сетка»: нота на каждом шаге текущей сетки, авто-голос, средний уровень. */
export function placeGrid(meter: Meter, grid: Grid): Note[] {
  const notes: Note[] = [];
  const MID_LEVEL = 3;
  const steps = stepsInBar(meter, grid);
  for (let i = 0; i < steps; i++) {
    const tick = cellStartTick(i, grid);
    notes.push({ tick, voice: autoVoice(tick, meter, grid), level: MID_LEVEL, grid: gridKey(grid) });
  }
  return notes;
}

/** Отсечь ноты, вышедшие за такт (например, после уменьшения размера). */
export function clampNotesToBar(notes: Note[], meter: Meter): Note[] {
  const bar = barTicks(meter);
  return notes.filter((n) => n.tick < bar);
}

export function defaultPattern(): Pattern {
  return {
    meter: { num: GRID.METER_NUM_DEFAULT, den: GRID.METER_DEN_DEFAULT },
    grid: { duration: GRID.DURATION_DEFAULT, triplet: GRID.TRIPLET_DEFAULT },
    bpm: TIMING.BPM_DEFAULT,
    master: SOUND.MASTER_DEFAULT,
    notes: [{ tick: 0, voice: GRID.SECTION_VOICE.bar, level: LEVEL.MAX, grid: '1/4' }],
  };
}

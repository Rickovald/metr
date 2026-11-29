/**
 * Схемы файлов и валидация. Этап 1 — только click. Миграций нет (новый проект).
 */
import { GRID, LEVEL, TIMING, SOUND } from '../config/constants';
import { type Pattern, type Note, SAMPLE_VOICE } from './pattern';
import { type Meter, type Denominator, barTicks, parseGridKey, gridKey, clampBpm } from './time';

export const APP = 'metr';
export const CLICK_VERSION = 1;

export interface ClickFile {
  app: typeof APP;
  kind: 'click';
  version: number;
  bpm: number;
  master: number;
  meter: Meter;
  grid: { duration: string; triplet: boolean };
  notes: Array<{ tick: number; voice: number; level: number; grid: string }>;
}

export function serializeClick(p: Pattern): ClickFile {
  return {
    app: APP,
    kind: 'click',
    version: CLICK_VERSION,
    bpm: p.bpm,
    master: p.master,
    meter: { ...p.meter },
    grid: { duration: p.grid.duration, triplet: p.grid.triplet },
    // Сэмпл-голос в файл не пишем (живёт только до перезагрузки).
    notes: p.notes
      .filter((n) => n.voice !== SAMPLE_VOICE)
      .map((n) => ({ tick: n.tick, voice: n.voice, level: n.level, grid: n.grid })),
  };
}

export type ParseResult =
  | { ok: true; pattern: Pattern }
  | { ok: false; errors: string[] };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

export function parseClick(raw: unknown): ParseResult {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['Файл не является объектом JSON'] };
  if (raw.app !== APP) errors.push(`Ожидалось app="${APP}"`);
  if (raw.kind !== 'click') errors.push('Ожидалось kind="click"');
  if (typeof raw.version !== 'number') errors.push('Нет поля version');

  const meter = parseMeter(raw.meter, errors);
  const bpm = clampBpm(numOr(raw.bpm, TIMING.BPM_DEFAULT));
  const master = clamp01(numOr(raw.master, SOUND.MASTER_DEFAULT));
  const grid = parseGrid(raw.grid, errors);

  const notes: Note[] = [];
  if (!Array.isArray(raw.notes)) {
    errors.push('Поле notes не массив');
  } else if (meter) {
    const bar = barTicks(meter);
    raw.notes.forEach((n, i) => validateNote(n, i, bar, notes, errors));
  }

  if (errors.length || !meter || !grid) return { ok: false, errors };
  return { ok: true, pattern: { meter, grid, bpm, master, notes } };
}

function parseMeter(v: unknown, errors: string[]): Meter | null {
  if (!isObj(v)) { errors.push('Нет поля meter'); return null; }
  const num = v.num, den = v.den;
  if (typeof num !== 'number' || num < GRID.METER_NUM_MIN || num > GRID.METER_NUM_MAX) {
    errors.push(`meter.num вне диапазона ${GRID.METER_NUM_MIN}..${GRID.METER_NUM_MAX}`);
    return null;
  }
  if (den !== 4 && den !== 8) { errors.push('meter.den должен быть 4 или 8'); return null; }
  return { num, den: den as Denominator };
}

function parseGrid(v: unknown, errors: string[]): Pattern['grid'] | null {
  if (!isObj(v)) { errors.push('Нет поля grid'); return null; }
  try {
    const key = v.triplet ? `${v.duration}T` : String(v.duration);
    return parseGridKey(key);
  } catch {
    errors.push(`Некорректная сетка: ${JSON.stringify(v)}`);
    return null;
  }
}

function validateNote(n: unknown, i: number, bar: number, out: Note[], errors: string[]): void {
  if (!isObj(n)) { errors.push(`notes[${i}] не объект`); return; }
  const { tick, voice, level, grid } = n as Record<string, unknown>;
  if (typeof tick !== 'number' || !Number.isInteger(tick) || tick < 0 || tick >= bar) {
    errors.push(`notes[${i}].tick вне такта (0..${bar - 1}): ${String(tick)}`); return;
  }
  if (typeof voice !== 'number' || voice < 0 || voice > SAMPLE_VOICE) {
    errors.push(`notes[${i}].voice вне диапазона 0..${SAMPLE_VOICE}`); return;
  }
  if (typeof level !== 'number' || level < LEVEL.MIN || level > LEVEL.MAX) {
    errors.push(`notes[${i}].level вне диапазона ${LEVEL.MIN}..${LEVEL.MAX}`); return;
  }
  let gkey: string;
  try { gkey = gridKey(parseGridKey(String(grid))); }
  catch { errors.push(`notes[${i}].grid некорректна: ${String(grid)}`); return; }
  out.push({ tick, voice, level, grid: gkey });
}

function numOr(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}
function clamp01(v: number): number { return Math.min(1, Math.max(0, v)); }

// ───────────────── Пресеты (список именованных паттернов) ─────────────────
export interface Preset { name: string; file: ClickFile; }

export function makePreset(name: string, p: Pattern): Preset {
  return { name, file: serializeClick(p) };
}

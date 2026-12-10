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

// ═══════════════════════ Цели (target) ═══════════════════════
import type { Chain, Segment, TempoPlan, CountIn } from './chain';
import { parseTagIds } from './tags';
import { CHAIN } from '../config/constants';

export const TARGET_VERSION = 1;
export const CHAIN_VERSION = 1;

/** Цель = паттерн одной дорожки (voice 0), уровень 0 = «любая динамика». */
export interface Target { id: string; name: string; pattern: Pattern; tags: string[]; }

export interface TargetFile {
  app: typeof APP; kind: 'target'; version: number;
  id: string; name: string;
  meter: Meter; grid: { duration: string; triplet: boolean };
  notes: Array<{ tick: number; level: number; grid: string }>;
  tags?: string[];
}

export function serializeTarget(t: Target): TargetFile {
  const p = t.pattern;
  return {
    app: APP, kind: 'target', version: TARGET_VERSION, id: t.id, name: t.name,
    meter: { ...p.meter }, grid: { duration: p.grid.duration, triplet: p.grid.triplet },
    notes: p.notes.map((n) => ({ tick: n.tick, level: n.level, grid: n.grid })),
    tags: [...t.tags],
  };
}

export type TargetResult = { ok: true; target: Target } | { ok: false; errors: string[] };

export function parseTarget(raw: unknown): TargetResult {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['Файл цели не объект'] };
  if (raw.app !== APP) errors.push(`Ожидалось app="${APP}"`);
  if (raw.kind !== 'target') errors.push('Ожидалось kind="target"');
  const id = typeof raw.id === 'string' && raw.id ? raw.id : uid('t');
  const name = typeof raw.name === 'string' ? raw.name : 'Цель';
  const meter = parseMeter(raw.meter, errors);
  const grid = parseGrid(raw.grid, errors);
  const notes: Note[] = [];
  if (!Array.isArray(raw.notes)) errors.push('notes не массив');
  else if (meter) {
    const bar = barTicks(meter);
    raw.notes.forEach((n, i) => validateTargetNote(n, i, bar, notes, errors));
  }
  if (errors.length || !meter || !grid) return { ok: false, errors };
  const pattern: Pattern = { meter, grid, bpm: TIMING.BPM_DEFAULT, master: 1, notes };
  return { ok: true, target: { id, name, pattern, tags: parseTagIds(raw.tags) } };
}

function validateTargetNote(n: unknown, i: number, bar: number, out: Note[], errors: string[]): void {
  if (!isObj(n)) { errors.push(`notes[${i}] не объект`); return; }
  const { tick, level, grid } = n as Record<string, unknown>;
  if (typeof tick !== 'number' || !Number.isInteger(tick) || tick < 0 || tick >= bar) {
    errors.push(`notes[${i}].tick вне такта (0..${bar - 1})`); return;
  }
  if (typeof level !== 'number' || level < LEVEL.MIN || level > LEVEL.MAX) {
    errors.push(`notes[${i}].level вне 0..${LEVEL.MAX}`); return;
  }
  let gkey: string;
  try { gkey = gridKey(parseGridKey(String(grid))); }
  catch { errors.push(`notes[${i}].grid некорректна`); return; }
  out.push({ tick, voice: 0, level, grid: gkey });
}

// ═══════════════════════ Цепочки (chain) ═══════════════════════
export interface ChainFile {
  app: typeof APP; kind: 'chain'; version: number;
  id: string; name: string;
  segments: Segment[]; laps: number; countIn: CountIn; segCountIn: CountIn; tempo: TempoPlan | null;
  click?: ClickFile; // опционально, самодостаточный бандл
  targets?: TargetFile[]; // цели, на которые ссылается цепочка
  tags?: string[];
}

export function serializeChain(c: Chain): Omit<ChainFile, 'click' | 'targets'> {
  return {
    app: APP, kind: 'chain', version: CHAIN_VERSION, id: c.id, name: c.name,
    segments: c.segments.map((s) => ({ ...s })), laps: c.laps,
    countIn: { ...c.countIn }, segCountIn: { ...c.segCountIn }, tempo: c.tempo ? { ...c.tempo } : null,
    tags: [...c.tags],
  };
}

/** Самодостаточный бандл: цепочка + все её цели (+ опционально клик). */
export function makeChainBundle(
  c: Chain, targetsById: Map<string, Target>, click?: Pattern,
): ChainFile {
  const ids = new Set(c.segments.map((s) => s.target));
  const targets: TargetFile[] = [];
  for (const id of ids) { const t = targetsById.get(id); if (t) targets.push(serializeTarget(t)); }
  const file: ChainFile = { ...serializeChain(c), targets };
  if (click) file.click = serializeClick(click);
  return file;
}

export type ChainResult =
  | { ok: true; chain: Chain; targets: Target[]; click: Pattern | null }
  | { ok: false; errors: string[] };

export function parseChain(raw: unknown): ChainResult {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['Файл цепочки не объект'] };
  if (raw.app !== APP) errors.push(`Ожидалось app="${APP}"`);
  if (raw.kind !== 'chain') errors.push('Ожидалось kind="chain"');
  const id = typeof raw.id === 'string' && raw.id ? raw.id : uid('c');
  const name = typeof raw.name === 'string' ? raw.name : 'Цепочка';
  const segments = parseSegments(raw.segments, errors);
  const laps = Math.max(0, Math.floor(numOr(raw.laps, CHAIN.LAPS_DEFAULT)));
  const countIn = parseCountIn(raw.countIn);
  const segCountIn = parseCountIn(raw.segCountIn);
  const tempo = parseTempo(raw.tempo, errors);

  const targets: Target[] = [];
  if (Array.isArray(raw.targets)) {
    raw.targets.forEach((t, i) => {
      const r = parseTarget(t);
      if (r.ok) targets.push(r.target); else errors.push(`targets[${i}]: ${r.errors.join('; ')}`);
    });
  }
  let click: Pattern | null = null;
  if (raw.click !== undefined) {
    const r = parseClick(raw.click);
    if (r.ok) click = r.pattern; else errors.push(`click: ${r.errors.join('; ')}`);
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, chain: { id, name, segments, laps, countIn, segCountIn, tempo, tags: parseTagIds(raw.tags) }, targets, click };
}

function parseSegments(v: unknown, errors: string[]): Segment[] {
  if (!Array.isArray(v)) { errors.push('segments не массив'); return []; }
  const out: Segment[] = [];
  v.forEach((s, i) => {
    if (!isObj(s) || typeof s.target !== 'string') { errors.push(`segments[${i}].target некорректен`); return; }
    const bars = Math.max(1, Math.floor(numOr(s.bars, CHAIN.SEG_BARS_DEFAULT)));
    out.push({ target: s.target, bars });
  });
  return out;
}

function parseCountIn(v: unknown): CountIn {
  if (!isObj(v)) return { on: false, bars: CHAIN.COUNTIN_DEFAULT };
  const bars = Math.min(CHAIN.COUNTIN_MAX, Math.max(CHAIN.COUNTIN_MIN, Math.floor(numOr(v.bars, CHAIN.COUNTIN_DEFAULT))));
  return { on: v.on === true, bars };
}

function parseTempo(v: unknown, errors: string[]): TempoPlan | null {
  if (v === null || v === undefined) return null;
  if (!isObj(v)) { errors.push('tempo некорректен'); return null; }
  return {
    start: clampBpm(numOr(v.start, TIMING.BPM_DEFAULT)),
    everyLaps: Math.max(1, Math.floor(numOr(v.everyLaps, CHAIN.TEMPO_EVERY_LAPS_DEFAULT))),
    delta: numOr(v.delta, CHAIN.TEMPO_DELTA_DEFAULT),
    max: clampBpm(numOr(v.max, TIMING.BPM_MAX)),
  };
}

let uidCounter = 0;
export function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}`;
}

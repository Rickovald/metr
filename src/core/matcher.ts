/** Сопоставление ударов игрока с ожидаемыми нотами. Пошаговый автомат, чистый. */
import { CHECK } from '../config/constants';
import { classify, dynClass, type Windows, type Klass, type Dyn } from './strictness';

const MS = 1000;

export interface SegPos { lap: number; segIndex: number; barInSeg: number; noteTick: number; }

export interface Expected {
  id: number;
  time: number; // audioTime ноты
  w: Windows;
  stepSec: number; // длительность шага (для devFrac)
  level: number; // ожидаемый уровень динамики (0 = любая)
  dynTol: number;
  meta: SegPos;
}

export type ResultKind = 'hit' | 'extra' | 'miss';

export interface Result {
  kind: ResultKind;
  time: number;
  klass?: Klass;
  devSec?: number; // знаковое: удар − нота (>0 — позже/отстал)
  devFrac?: number; // devSec / stepSec
  dyn?: Dyn;
  expectedId?: number;
  meta?: SegPos;
}

export class Matcher {
  private pending: Expected[] = [];
  private all: Result[] = [];
  private seq = 0;

  reset(): void { this.lastMeta = null; this.pending = []; this.all = []; this.seq = 0; }

  nextId(): number { this.seq += 1; return this.seq; }

  private lastMeta: SegPos | null = null;

  addExpected(e: Omit<Expected, 'id'>): number {
    const id = this.nextId();
    this.lastMeta = e.meta;
    this.pending.push({ ...e, id });
    return id;
  }

  /** Удар игрока. peakLevel — уровень 1..5 (для динамики), либо undefined. */
  onHit(time: number, peakLevel?: number): Result {
    let best: Expected | null = null;
    let bestAbs = Infinity;
    for (const e of this.pending) {
      // цепляем в пределах capture (полрасстояния до соседа), а не только edge:
      // явно опоздавшая/ранняя нота должна считаться сыгранной «на грани», а не пропуском+лишним.
      const cap = e.w.capture ?? e.w.edge;
      const dev = Math.abs(time - e.time);
      if (dev <= cap && dev < bestAbs) { best = e; bestAbs = dev; }
    }
    if (!best) {
      const r: Result = { kind: 'extra', time, meta: this.lastMeta ?? undefined };
      this.all.push(r);
      return r;
    }
    const devSec = time - best.time;
    const klass = classify(Math.abs(devSec), best.w) ?? 'edge';
    const r: Result = {
      kind: 'hit', time, klass, devSec, devFrac: devSec / best.stepSec,
      expectedId: best.id, meta: best.meta,
    };
    if (peakLevel !== undefined && best.level > 0) {
      r.dyn = dynClass(peakLevel, best.level, best.dynTol);
    }
    this.decide(best.id);
    this.all.push(r);
    return r;
  }

  /** Ноты, окно которых закрылось без удара → пропуск. */
  collectMisses(now: number): Result[] {
    const margin = CHECK.DECISION_MARGIN_MS / MS;
    const out: Result[] = [];
    const stillPending: Expected[] = [];
    for (const e of this.pending) {
      if (e.time + (e.w.capture ?? e.w.edge) + margin < now) {
        const r: Result = { kind: 'miss', time: e.time, expectedId: e.id, meta: e.meta };
        out.push(r); this.all.push(r);
      } else stillPending.push(e);
    }
    this.pending = stillPending;
    return out;
  }

  private decide(id: number): void { this.pending = this.pending.filter((e) => e.id !== id); }

  results(): Result[] { return this.all; }
  pendingCount(): number { return this.pending.length; }
}

/**
 * Диагностика тайминга (ADR-1). Оборачивает любой Transport, считает:
 *  - late: события, запланированные в прошлом (audioTime < now) — причина сбоев клика;
 *  - lead: запас audioTime − now (мс);
 *  - intervalErr: отклонение фактического интервала между событиями от идеального (мс).
 */
import type { Transport, LoopSchedule, FiredEvent, TransportKind, SegmentProvider } from './types';
import { secPerTick } from './timing';

const MS = 1000;
const RING = 2048;

export interface ProbeStats {
  kind: TransportKind;
  fired: number;
  late: number;
  minLeadMs: number;
  lastLeadMs: number;
  maxIntervalErrMs: number;
  p1LeadMs: number; // 1-й перцентиль запаса — худшие случаи
}

export class Probe<P> implements Transport<P> {
  private leads: number[] = [];
  private fired = 0;
  private late = 0;
  private minLead = Infinity;
  private lastLead = 0;
  private maxIntervalErr = 0;
  private bpm: number;
  private prev: { audioTime: number; tick: number } | null = null;
  private userCb: ((e: FiredEvent<P>) => void) | null = null;

  constructor(private inner: Transport<P>, private now: () => number, bpm: number, private ppqn: number) {
    this.bpm = bpm;
    this.inner.onFire((e) => this.record(e));
  }

  get kind(): TransportKind { return this.inner.kind; }
  get playing(): boolean { return this.inner.playing; }
  setSchedule(s: LoopSchedule<P>): void { this.inner.setSchedule(s); }
  start(): void { this.prev = null; this.inner.start(); }
  stop(): void { this.inner.stop(); }
  setBpm(bpm: number): void { this.bpm = bpm; this.inner.setBpm(bpm); }
  positionTick(): number { return this.inner.positionTick(); }
  onFire(cb: (e: FiredEvent<P>) => void): void { this.userCb = cb; }
  setProgram(p: SegmentProvider<P> | null): void { this.inner.setProgram(p); }
  onSegment(cb: (index: number, meta: unknown) => void): void { this.inner.onSegment(cb); }
  onEnd(cb: () => void): void { this.inner.onEnd(cb); }

  reset(): void {
    this.leads = []; this.fired = 0; this.late = 0;
    this.minLead = Infinity; this.lastLead = 0; this.maxIntervalErr = 0; this.prev = null;
  }

  stats(): ProbeStats {
    return {
      kind: this.inner.kind,
      fired: this.fired,
      late: this.late,
      minLeadMs: this.minLead === Infinity ? 0 : this.minLead,
      lastLeadMs: this.lastLead,
      maxIntervalErrMs: this.maxIntervalErr,
      p1LeadMs: this.percentile(this.leads, 0.01),
    };
  }

  private record(e: FiredEvent<P>): void {
    const leadMs = (e.audioTime - this.now()) * MS;
    this.fired++;
    this.lastLead = leadMs;
    if (leadMs < 0) this.late++;
    if (leadMs < this.minLead) this.minLead = leadMs;
    if (this.leads.length < RING) this.leads.push(leadMs);
    if (this.prev) {
      const expected = (e.globalTick - this.prev.tick) * secPerTick(this.bpm, this.ppqn);
      const actual = e.audioTime - this.prev.audioTime;
      const errMs = Math.abs(actual - expected) * MS;
      if (errMs > this.maxIntervalErr) this.maxIntervalErr = errMs;
    }
    this.prev = { audioTime: e.audioTime, tick: e.globalTick };
    this.userCb?.(e);
  }

  private percentile(arr: number[], pct: number): number {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor(pct * (sorted.length - 1)));
    return sorted[idx] ?? 0;
  }
}

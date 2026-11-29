/** Транспорт на dead-on (DeadOnClock). audioTime берётся с часов AudioContext.
 *  Два режима: цикл одного расписания (метроном) и программа сегментов (цепочка). */
import { DeadOnClock, type ClockTickEvent, type SchedulerType } from 'dead-on';
import type {
  Transport, LoopSchedule, FiredEvent, TransportKind, SegmentProvider,
} from './types';
import { buildLookup, tickAt, floorMod, type TempoRef } from './timing';

export interface DeadOnDeps {
  ctx: AudioContext;
  lookaheadMs: number;
  intervalMs: number;
  scheduler: SchedulerType;
}

export class DeadOnTransport<P> implements Transport<P> {
  readonly kind: TransportKind = 'deadon';
  private clock: DeadOnClock;
  private schedule: LoopSchedule<P> | null = null;
  private lookup: Array<Array<P>> = [];
  private running = false;
  private fireCb: ((e: FiredEvent<P>) => void) | null = null;
  private ref: TempoRef; // обновляется каждым тиком — для плейхеда

  private program: SegmentProvider<P> | null = null;
  private segCb: ((index: number, meta: unknown) => void) | null = null;
  private endCb: (() => void) | null = null;
  private iterStartTick = 0;
  private iterTicks = 0;
  private iterIndex = 0;

  constructor(private deps: DeadOnDeps, ppqn: number, bpm: number) {
    this.ref = { refTick: 0, refTime: 0, bpm, ppqn };
    this.clock = new DeadOnClock({
      bpm, ppqn,
      lookahead: deps.lookaheadMs,
      interval: deps.intervalMs,
      audioContext: deps.ctx,
      scheduler: deps.scheduler,
    });
    this.clock.on('tick', (e) => this.onTick(e));
  }

  get playing(): boolean { return this.running; }

  setSchedule(s: LoopSchedule<P>): void {
    this.schedule = s;
    this.lookup = buildLookup(s);
  }

  setProgram(provider: SegmentProvider<P> | null): void { this.program = provider; }
  onSegment(cb: (index: number, meta: unknown) => void): void { this.segCb = cb; }
  onEnd(cb: () => void): void { this.endCb = cb; }

  start(): void {
    if (this.running) return;
    this.iterStartTick = 0;
    this.iterIndex = 0;
    if (this.program) {
      const seg = this.program(0);
      if (!seg) return;
      this.schedule = seg.schedule;
      this.lookup = buildLookup(seg.schedule);
      this.iterTicks = seg.schedule.loopTicks;
      this.clock.setBpm(seg.bpm);
      this.running = true;
      this.segCb?.(0, seg.meta);
      void this.clock.start();
      return;
    }
    if (!this.schedule) return;
    this.iterTicks = this.schedule.loopTicks;
    this.running = true;
    void this.clock.start();
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.clock.stop();
  }

  setBpm(bpm: number): void { this.clock.setBpm(bpm); }

  positionTick(): number {
    if (!this.running || !this.schedule) return 0;
    const t = tickAt(this.deps.ctx.currentTime, this.ref);
    if (this.program) return Math.min(this.iterTicks, Math.max(0, t - this.iterStartTick));
    return floorMod(t, this.schedule.loopTicks);
  }

  onFire(cb: (e: FiredEvent<P>) => void): void { this.fireCb = cb; }

  private onTick(e: ClockTickEvent): void {
    this.ref = { refTick: e.tick, refTime: e.audioTime, bpm: e.bpm, ppqn: e.ppqn };
    if (!this.schedule) return;
    // границы итераций (в программе)
    while (this.program && e.tick >= this.iterStartTick + this.iterTicks) {
      if (!this.advanceIteration()) return; // программа завершена
    }
    if (!this.fireCb) return;
    const local = this.program ? e.tick - this.iterStartTick : e.tick % this.schedule.loopTicks;
    const slot = this.lookup[local];
    if (slot && slot.length) {
      for (const p of slot) this.fireCb({ payload: p, audioTime: e.audioTime, globalTick: e.tick });
    }
  }

  private advanceIteration(): boolean {
    const boundary = this.iterStartTick + this.iterTicks;
    const seg = this.program?.(this.iterIndex + 1) ?? null;
    if (!seg) { this.running = false; this.clock.stop(); this.endCb?.(); return false; }
    this.schedule = seg.schedule;
    this.lookup = buildLookup(seg.schedule);
    this.iterStartTick = boundary;
    this.iterTicks = seg.schedule.loopTicks;
    this.iterIndex += 1;
    this.clock.setBpm(seg.bpm);
    this.segCb?.(this.iterIndex, seg.meta);
    return true;
  }
}

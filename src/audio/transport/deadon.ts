/** Транспорт на dead-on (DeadOnClock). audioTime берётся с часов AudioContext. */
import { DeadOnClock, type ClockTickEvent, type SchedulerType } from 'dead-on';
import type { Transport, LoopSchedule, FiredEvent, TransportKind } from './types';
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

  start(): void {
    if (this.running) return;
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
    return floorMod(tickAt(this.deps.ctx.currentTime, this.ref), this.schedule.loopTicks);
  }

  onFire(cb: (e: FiredEvent<P>) => void): void { this.fireCb = cb; }

  private onTick(e: ClockTickEvent): void {
    // Опорная точка для плейхеда — реальный тик с его audioTime.
    this.ref = { refTick: e.tick, refTime: e.audioTime, bpm: e.bpm, ppqn: e.ppqn };
    if (!this.schedule || !this.fireCb) return;
    const slot = this.lookup[e.tick % this.schedule.loopTicks];
    if (slot && slot.length) {
      for (const p of slot) this.fireCb({ payload: p, audioTime: e.audioTime, globalTick: e.tick });
    }
  }
}

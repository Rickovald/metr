/** Собственный планировщик «two clocks» (ADR-1). Таймер инъектируется (для тестов). */
import type { Transport, LoopSchedule, FiredEvent, TransportKind } from './types';
import type { FrameTimer } from './worker-timer';
import { type TempoRef, audioTimeOf, tickAt, rebaseTempo, buildLookup, floorMod } from './timing';

export interface LookaheadDeps {
  now: () => number; // ctx.currentTime
  timer: FrameTimer;
  windowSec: number; // окно упреждения
  startDelaySec: number;
}

export class LookaheadTransport<P> implements Transport<P> {
  readonly kind: TransportKind = 'lookahead';
  private schedule: LoopSchedule<P> | null = null;
  private lookup: Array<Array<P>> = [];
  private ref: TempoRef;
  private nextTick = 0;
  private running = false;
  private fireCb: ((e: FiredEvent<P>) => void) | null = null;

  constructor(private deps: LookaheadDeps, private ppqn: number, bpm: number) {
    this.ref = { refTick: 0, refTime: 0, bpm, ppqn };
  }

  get playing(): boolean { return this.running; }

  setSchedule(s: LoopSchedule<P>): void {
    this.schedule = s;
    this.lookup = buildLookup(s);
  }

  start(): void {
    if (this.running || !this.schedule) return;
    const t0 = this.deps.now() + this.deps.startDelaySec;
    this.ref = { refTick: 0, refTime: t0, bpm: this.ref.bpm, ppqn: this.ppqn };
    this.nextTick = 0;
    this.running = true;
    this.deps.timer.start(() => this.onFrame());
    this.onFrame();
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.deps.timer.stop();
  }

  setBpm(bpm: number): void {
    if (this.running) this.ref = rebaseTempo(this.ref, this.nextTick, bpm);
    else this.ref = { ...this.ref, bpm };
  }

  positionTick(): number {
    if (!this.running || !this.schedule) return 0;
    return floorMod(tickAt(this.deps.now(), this.ref), this.schedule.loopTicks);
  }

  onFire(cb: (e: FiredEvent<P>) => void): void { this.fireCb = cb; }

  private onFrame(): void {
    if (!this.running || !this.schedule) return;
    const loop = this.schedule.loopTicks;
    const horizon = this.deps.now() + this.deps.windowSec;
    while (audioTimeOf(this.nextTick, this.ref) < horizon) {
      const at = audioTimeOf(this.nextTick, this.ref);
      const slot = this.lookup[this.nextTick % loop];
      if (slot && slot.length && this.fireCb) {
        for (const p of slot) this.fireCb({ payload: p, audioTime: at, globalTick: this.nextTick });
      }
      this.nextTick++;
    }
  }
}

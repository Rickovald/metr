/** Собственный планировщик «two clocks» (ADR-1). Таймер инъектируется (для тестов).
 *  Два режима: цикл одного расписания (метроном) и программа сегментов (цепочка). */
import type {
  Transport, LoopSchedule, FiredEvent, TransportKind, SegmentProvider,
} from './types';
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

  // режим программы
  private program: SegmentProvider<P> | null = null;
  private segCb: ((index: number, meta: unknown) => void) | null = null;
  private endCb: (() => void) | null = null;
  private iterStartTick = 0;
  private iterTicks = 0;
  private iterIndex = 0;

  constructor(private deps: LookaheadDeps, private ppqn: number, bpm: number) {
    this.ref = { refTick: 0, refTime: 0, bpm, ppqn };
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
    const t0 = this.deps.now() + this.deps.startDelaySec;
    this.nextTick = 0;
    this.iterStartTick = 0;
    this.iterIndex = 0;
    if (this.program) {
      const seg = this.program(0);
      if (!seg) return; // пустая программа
      this.schedule = seg.schedule;
      this.lookup = buildLookup(seg.schedule);
      this.iterTicks = seg.schedule.loopTicks;
      this.ref = { refTick: 0, refTime: t0, bpm: seg.bpm, ppqn: this.ppqn };
      this.running = true;
      this.deps.timer.start(() => this.onFrame());
      this.segCb?.(0, seg.meta);
      this.onFrame();
      return;
    }
    if (!this.schedule) return;
    this.iterTicks = this.schedule.loopTicks;
    this.ref = { refTick: 0, refTime: t0, bpm: this.ref.bpm, ppqn: this.ppqn };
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
    const t = tickAt(this.deps.now(), this.ref);
    if (this.program) {
      const local = t - this.iterStartTick;
      return Math.min(this.iterTicks, Math.max(0, local));
    }
    return floorMod(t, this.schedule.loopTicks);
  }

  onFire(cb: (e: FiredEvent<P>) => void): void { this.fireCb = cb; }

  private onFrame(): void {
    if (!this.running || !this.schedule) return;
    const horizon = this.deps.now() + this.deps.windowSec;
    while (audioTimeOf(this.nextTick, this.ref) < horizon) {
      // граница итерации
      if (this.nextTick >= this.iterStartTick + this.iterTicks) {
        if (!this.advanceIteration()) return; // программа закончилась — стоп внутри
        continue;
      }
      const at = audioTimeOf(this.nextTick, this.ref);
      const local = this.program ? this.nextTick - this.iterStartTick
                                 : this.nextTick % this.schedule.loopTicks;
      const slot = this.lookup[local];
      if (slot && slot.length && this.fireCb) {
        for (const p of slot) this.fireCb({ payload: p, audioTime: at, globalTick: this.nextTick });
      }
      this.nextTick++;
    }
  }

  /** Перейти к следующей итерации. false — программа завершена (транспорт остановлен). */
  private advanceIteration(): boolean {
    const boundary = this.iterStartTick + this.iterTicks;
    if (this.program) {
      const seg = this.program(this.iterIndex + 1);
      if (!seg) { this.running = false; this.deps.timer.stop(); this.endCb?.(); return false; }
      this.ref = rebaseTempo(this.ref, boundary, seg.bpm);
      this.schedule = seg.schedule;
      this.lookup = buildLookup(seg.schedule);
      this.iterStartTick = boundary;
      this.iterTicks = seg.schedule.loopTicks;
      this.iterIndex += 1;
      this.segCb?.(this.iterIndex, seg.meta);
      return true;
    }
    // цикл одного расписания
    this.iterStartTick = boundary;
    this.iterTicks = this.schedule!.loopTicks;
    this.iterIndex += 1;
    return true;
  }
}

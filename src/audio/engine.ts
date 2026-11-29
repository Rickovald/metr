/**
 * Аудио-движок: AudioContext, пул голосов, шины master/guide, транспорт (с probe).
 * Два режима воспроизведения: метроном (цикл клика) и цепочка (программа сегментов).
 * Горячий путь (fire): createBufferSource → connect → start(audioTime).
 */
import { TIMING, GUIDE } from '../config/constants';
import { type Pattern } from '../core/pattern';
import { barTicks } from '../core/time';
import { type Chain, type Iter, describeIteration } from '../core/chain';
import { VoicePool } from './synth';
import {
  createTransport, Probe, type Transport, type TransportKind,
  type LoopSchedule, type ProbeStats, type FiredEvent, type SchedEvent, type ProgramSegment,
} from './transport';

export type Bus = 'master' | 'guide';
export interface Hit { buffer: AudioBuffer; bus: Bus; }
export type ClickPayload = Hit[];

/** Метаданные сегмента для UI (круг/сегмент/раскладка). */
export interface SegMeta {
  iter: Iter;
  segTicks: number;
  targetBar: number;
}

export type Targets = Map<string, Pattern>;

export class Engine {
  private ctx: AudioContext;
  private pool: VoicePool;
  private master: GainNode;
  private guideGain: GainNode;
  private transport!: Transport<ClickPayload>;
  private probe!: Probe<ClickPayload>;
  private kind: TransportKind;

  private program: ((index: number) => ProgramSegment<ClickPayload> | null) | null = null;
  private curMeta: SegMeta | null = null;
  private segCb: ((meta: SegMeta | null) => void) | null = null;
  private endCb: (() => void) | null = null;
  private guideOn: boolean = GUIDE.ON_DEFAULT;

  constructor(private pattern: Pattern) {
    const Ctx: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx({ latencyHint: 'interactive' });
    this.pool = new VoicePool(this.ctx);
    this.master = this.ctx.createGain();
    this.master.gain.value = pattern.master;
    this.master.connect(this.ctx.destination);
    this.guideGain = this.ctx.createGain();
    this.guideGain.gain.value = this.guideOn ? GUIDE.VOL_DEFAULT : 0;
    this.guideGain.connect(this.ctx.destination);
    this.kind = TIMING.TRANSPORT_DEFAULT;
    this.makeChain();
  }

  private makeChain(): void {
    const t = createTransport<ClickPayload>(this.kind, this.ctx, TIMING.PPQ, this.pattern.bpm);
    this.probe = new Probe<ClickPayload>(t, () => this.ctx.currentTime, this.pattern.bpm, TIMING.PPQ);
    this.transport = this.probe;
    this.transport.onFire((e) => this.fire(e));
    this.transport.onSegment((_i, meta) => { this.curMeta = (meta as SegMeta) ?? null; this.segCb?.(this.curMeta); });
    this.transport.onEnd(() => { this.curMeta = null; this.endCb?.(); });
    this.transport.setProgram(this.program);
    if (!this.program) this.transport.setSchedule(this.buildClickBar());
  }

  private fire(e: FiredEvent<ClickPayload>): void {
    for (const hit of e.payload) {
      const src = this.ctx.createBufferSource();
      src.buffer = hit.buffer;
      src.connect(hit.bus === 'guide' ? this.guideGain : this.master);
      src.start(e.audioTime);
    }
  }

  // ───────── расписания ─────────
  private clickBarTicks(): number { return barTicks(this.pattern.meter); }

  /** Один такт клика (для метронома и count-in). */
  private buildClickBar(): LoopSchedule<ClickPayload> {
    const loopTicks = this.clickBarTicks();
    return { loopTicks, ppqn: TIMING.PPQ, events: this.clickEvents(loopTicks) };
  }

  /** События клика, замощённые по тактам в [0, totalTicks). */
  private clickEvents(totalTicks: number): Array<SchedEvent<ClickPayload>> {
    const bar = this.clickBarTicks();
    const map = new Map<number, Hit[]>();
    for (let base = 0; base < totalTicks; base += bar) {
      for (const n of this.pattern.notes) {
        const local = base + n.tick;
        if (local >= totalTicks || n.tick >= bar) continue;
        const buf = this.pool.buffer(n.voice, n.level);
        if (!buf) continue;
        push(map, local, { buffer: buf, bus: 'master' });
      }
    }
    return toEvents(map);
  }

  /** guide-события цели: bars копий паттерна цели, шаг targetBar. */
  private guideEvents(target: Pattern, bars: number, targetBar: number, segTicks: number): Map<number, Hit[]> {
    const map = new Map<number, Hit[]>();
    const g = this.pool.guide();
    for (let b = 0; b < bars; b++) {
      for (const n of target.notes) {
        const local = b * targetBar + n.tick;
        if (local >= segTicks) continue;
        push(map, local, { buffer: g, bus: 'guide' });
      }
    }
    return map;
  }

  private buildSegment(iter: Iter, targets: Targets): ProgramSegment<ClickPayload> {
    if (iter.phase === 'countin') {
      const loopTicks = this.clickBarTicks();
      return {
        schedule: { loopTicks, ppqn: TIMING.PPQ, events: this.clickEvents(loopTicks) },
        bpm: iter.bpm,
        meta: { iter, segTicks: loopTicks, targetBar: loopTicks } satisfies SegMeta,
      };
    }
    const target = targets.get(iter.target);
    const targetBar = target ? barTicks(target.meter) : this.clickBarTicks();
    const segTicks = iter.bars * targetBar;
    // слить клик + guide
    const map = new Map<number, Hit[]>();
    for (const ev of this.clickEvents(segTicks)) map.set(ev.tick, [...(map.get(ev.tick) ?? []), ...ev.payload]);
    if (target) {
      for (const [tick, hits] of this.guideEvents(target, iter.bars, targetBar, segTicks)) {
        map.set(tick, [...(map.get(tick) ?? []), ...hits]);
      }
    }
    return {
      schedule: { loopTicks: segTicks, ppqn: TIMING.PPQ, events: toEvents(map) },
      bpm: iter.bpm,
      meta: { iter, segTicks, targetBar } satisfies SegMeta,
    };
  }

  // ───────── транспорт/правки ─────────
  refresh(): void { if (!this.program) this.transport.setSchedule(this.buildClickBar()); }

  setBpm(bpm: number): void { this.pattern.bpm = bpm; this.transport.setBpm(bpm); }
  setMaster(m: number): void { this.pattern.master = m; this.master.gain.value = m; }

  setGuide(on: boolean, vol: number): void {
    this.guideOn = on;
    this.guideGain.gain.value = on ? vol : 0;
  }
  guideEnabled(): boolean { return this.guideOn; }

  async resume(): Promise<void> { if (this.ctx.state !== 'running') await this.ctx.resume(); }

  /** Метроном: цикл одного такта клика. */
  async play(): Promise<void> {
    await this.resume();
    this.program = null;
    this.transport.setProgram(null);
    this.transport.setSchedule(this.buildClickBar());
    this.probe.reset();
    this.transport.start();
  }

  /** Цепочка: программа сегментов (count-in + круги со сменой темпа). */
  async playChain(chain: Chain, targets: Targets): Promise<void> {
    await this.resume();
    const base = this.pattern.bpm;
    this.program = (index: number): ProgramSegment<ClickPayload> | null => {
      const iter = describeIteration(chain, base, index);
      if (!iter) return null;
      return this.buildSegment(iter, targets);
    };
    this.transport.setProgram(this.program);
    this.probe.reset();
    this.transport.start();
  }

  stop(): void { this.transport.stop(); this.curMeta = null; }
  get playing(): boolean { return this.transport.playing; }
  inChain(): boolean { return this.program !== null; }

  positionTick(): number { return this.transport.positionTick(); }
  loopTicks(): number { return this.curMeta ? this.curMeta.segTicks : this.clickBarTicks(); }

  /** Текущая позиция в цепочке для статуса и плейхеда цели. */
  chainPosition(): { meta: SegMeta; barInSeg: number; tickInBar: number } | null {
    if (!this.program || !this.curMeta) return null;
    const pos = this.transport.positionTick();
    const tb = this.curMeta.targetBar;
    const barInSeg = Math.floor(pos / tb);
    return { meta: this.curMeta, barInSeg, tickInBar: pos - barInSeg * tb };
  }

  onSegment(cb: (meta: SegMeta | null) => void): void { this.segCb = cb; }
  onEnd(cb: () => void): void { this.endCb = cb; }

  // ── Диагностика (H1) ──
  transportKind(): TransportKind { return this.kind; }
  setTransportKind(kind: TransportKind): void {
    if (kind === this.kind) return;
    const wasPlaying = this.transport.playing;
    const wasChain = this.program !== null;
    this.transport.stop();
    this.kind = kind;
    this.makeChain();
    if (wasPlaying) { if (wasChain) this.transport.start(); else void this.play(); }
  }
  probeStats(): ProbeStats { return this.probe.stats(); }
  resetProbe(): void { this.probe.reset(); }

  // ── Сэмпл ──
  async loadSample(data: ArrayBuffer): Promise<void> { await this.pool.loadSample(data); this.refresh(); }
  hasSample(): boolean { return this.pool.hasSample(); }
  clearSample(): void { this.pool.clearSample(); this.refresh(); }
}

function push(map: Map<number, Hit[]>, tick: number, hit: Hit): void {
  const arr = map.get(tick);
  if (arr) arr.push(hit); else map.set(tick, [hit]);
}
function toEvents(map: Map<number, Hit[]>): Array<SchedEvent<ClickPayload>> {
  return [...map.entries()].map(([tick, payload]) => ({ tick, payload })).sort((a, b) => a.tick - b.tick);
}

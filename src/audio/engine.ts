/**
 * Аудио-движок: AudioContext, пул голосов, мастер-громкость, транспорт (с probe).
 * Горячий путь (fire): createBufferSource → start(audioTime). Без синтеза и аллокаций массивов.
 */
import { TIMING } from '../config/constants';
import { type Pattern } from '../core/pattern';
import { barTicks } from '../core/time';
import { VoicePool } from './synth';
import { groupByTick } from './schedule';
import {
  createTransport, Probe, type Transport, type TransportKind,
  type LoopSchedule, type ProbeStats, type FiredEvent, type SchedEvent,
} from './transport';

export type ClickPayload = AudioBuffer[];

export class Engine {
  private ctx: AudioContext;
  private pool: VoicePool;
  private master: GainNode;
  private transport!: Transport<ClickPayload>;
  private probe!: Probe<ClickPayload>;
  private kind: TransportKind;

  constructor(private pattern: Pattern) {
    const Ctx: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx({ latencyHint: 'interactive' });
    this.pool = new VoicePool(this.ctx);
    this.master = this.ctx.createGain();
    this.master.gain.value = pattern.master;
    this.master.connect(this.ctx.destination);
    this.kind = TIMING.TRANSPORT_DEFAULT;
    this.makeChain();
  }

  private makeChain(): void {
    const t = createTransport<ClickPayload>(this.kind, this.ctx, TIMING.PPQ, this.pattern.bpm);
    this.probe = new Probe<ClickPayload>(t, () => this.ctx.currentTime, this.pattern.bpm, TIMING.PPQ);
    this.transport = this.probe;
    this.transport.onFire((e) => this.fire(e));
    this.transport.setSchedule(this.buildSchedule());
  }

  private fire(e: FiredEvent<ClickPayload>): void {
    for (const buf of e.payload) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.master);
      src.start(e.audioTime);
    }
  }

  private buildSchedule(): LoopSchedule<ClickPayload> {
    const loopTicks = barTicks(this.pattern.meter);
    const groups = groupByTick(this.pattern.notes);
    const events: Array<SchedEvent<ClickPayload>> = [];
    for (const [tick, notes] of groups) {
      if (tick < 0 || tick >= loopTicks) continue;
      const bufs: AudioBuffer[] = [];
      for (const nt of notes) {
        const b = this.pool.buffer(nt.voice, nt.level);
        if (b) bufs.push(b);
      }
      if (bufs.length) events.push({ tick, payload: bufs });
    }
    events.sort((a, b) => a.tick - b.tick);
    return { loopTicks, ppqn: TIMING.PPQ, events };
  }

  /** Пересобрать расписание (после правки нот, размера, загрузки сэмпла). */
  refresh(): void { this.transport.setSchedule(this.buildSchedule()); }

  setPattern(p: Pattern): void {
    const bpmChanged = p.bpm !== this.pattern.bpm;
    this.pattern = p;
    this.master.gain.value = p.master;
    if (bpmChanged) this.transport.setBpm(p.bpm);
    this.refresh();
  }

  setBpm(bpm: number): void { this.pattern.bpm = bpm; this.transport.setBpm(bpm); }
  setMaster(m: number): void { this.pattern.master = m; this.master.gain.value = m; }

  async play(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.transport.setSchedule(this.buildSchedule());
    this.probe.reset();
    this.transport.start();
  }

  stop(): void { this.transport.stop(); }
  get playing(): boolean { return this.transport.playing; }

  positionTick(): number { return this.transport.positionTick(); }
  loopTicks(): number { return barTicks(this.pattern.meter); }

  // ── Диагностика (H1) ──
  transportKind(): TransportKind { return this.kind; }
  setTransportKind(kind: TransportKind): void {
    if (kind === this.kind) return;
    const wasPlaying = this.transport.playing;
    this.transport.stop();
    this.kind = kind;
    this.makeChain();
    if (wasPlaying) void this.play();
  }
  probeStats(): ProbeStats { return this.probe.stats(); }
  resetProbe(): void { this.probe.reset(); }

  // ── Сэмпл ──
  async loadSample(data: ArrayBuffer): Promise<void> { await this.pool.loadSample(data); this.refresh(); }
  hasSample(): boolean { return this.pool.hasSample(); }
  clearSample(): void { this.pool.clearSample(); this.refresh(); }
}

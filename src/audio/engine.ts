/**
 * Аудио-движок: AudioContext, пул голосов, шины master/guide, транспорт (с probe),
 * цепочка (программа сегментов) и проверка попадания (matcher по guide-нотам).
 */
import { TIMING, GUIDE, DYNAMICS, DETECTOR } from '../config/constants';
import { type Pattern } from '../core/pattern';
import { barTicks, secPerTick, stepTicks, parseGridKey } from '../core/time';
import { type Chain, type Iter, describeIteration } from '../core/chain';
import { Matcher, type Result, type SegPos, type Expected } from '../core/matcher';
import { preset as strictnessPreset, windows } from '../core/strictness';
import { buildReport } from '../core/report';
import { VoicePool } from './synth';
import {
  createTransport, Probe, type Transport,
  type LoopSchedule, type ProbeStats, type FiredEvent, type SchedEvent, type ProgramSegment,
} from './transport';

export type Bus = 'master' | 'guide';
export interface ExpectInfo { stepSec: number; maxSec: number; level: number; meta: SegPos; }
export interface Hit { buffer?: AudioBuffer; bus: Bus; expect?: ExpectInfo; }
export type ClickPayload = Hit[];

export interface SegMeta { iter: Iter; segTicks: number; targetBar: number; }
export type Targets = Map<string, Pattern>;

/** Адаптивный диапазон динамики: пики → уровень 1..5 по p10/p90 сессии. */
class DynamicsRange {
  private peaks: number[] = [];
  reset(): void { this.peaks = []; }
  add(db: number): void { if (Number.isFinite(db)) this.peaks.push(db); }
  toLevel(db: number): number {
    const NEUTRAL = 3;
    if (this.peaks.length < DYNAMICS.MIN_HITS) return NEUTRAL;
    const s = [...this.peaks].sort((a, b) => a - b);
    const lo = pct(s, DYNAMICS.P_LOW), hi = pct(s, DYNAMICS.P_HIGH);
    if (hi - lo < 1e-6) return NEUTRAL;
    const L = 1 + 4 * ((db - lo) / (hi - lo));
    return Math.min(5, Math.max(1, Math.round(L)));
  }
}
function pct(sorted: number[], p: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * (sorted.length - 1))));
  return sorted[i] ?? 0;
}

export class Engine {
  private ctx: AudioContext;
  private pool: VoicePool;
  private master: GainNode;
  private guideGain: GainNode;
  private transport!: Transport<ClickPayload>;
  private probe!: Probe<ClickPayload>;

  private program: ((index: number) => ProgramSegment<ClickPayload> | null) | null = null;
  private curMeta: SegMeta | null = null;
  private segCb: ((meta: SegMeta | null) => void) | null = null;
  private hintCb: ((refractoryMs: number) => void) | null = null;
  private endCb: (() => void) | null = null;
  private guideOn: boolean = GUIDE.ON_DEFAULT;
  private guideMode: 'all' | 'countin' = 'all';

  // проверка
  private checkActive = false;
  private strictnessIdx = 1;
  private dynCheck = false;
  private matcher = new Matcher();
  private dynRange = new DynamicsRange();
  private resultCb: ((r: Result) => void) | null = null;
  private dbgExpected = 0;
  private dbgHits = 0;
  private dbgDropped = 0;
  private expLog: Array<{ time: number; stepSec: number; level?: number; meta: SegPos }> = [];
  private expFull: Array<Omit<Expected, 'id'>> = [];
  private calibBeats: number[] | null = null;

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
    this.makeChain();
  }

  audioContext(): AudioContext { return this.ctx; }

  private makeChain(): void {
    const t = createTransport<ClickPayload>(this.ctx, TIMING.PPQ, this.pattern.bpm);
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
      if (hit.buffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = hit.buffer;
        src.connect(hit.bus === 'guide' ? this.guideGain : this.master);
        src.start(e.audioTime);
      }
      if (this.checkActive && hit.expect) this.registerExpected(e.audioTime, hit.expect);
    }
    if (this.calibBeats && e.payload.some((h) => h.buffer)) this.calibBeats.push(e.audioTime);
  }

  /** Задержка вывода: нота слышна на столько позже планирования. */
  private outputLatency(): number {
    const c = this.ctx as AudioContext & { outputLatency?: number; baseLatency?: number };
    return c.outputLatency || c.baseLatency || 0;
  }

  private registerExpected(time: number, ex: ExpectInfo): void {
    const p = strictnessPreset(this.strictnessIdx);
    const w = windows(p, ex.stepSec, ex.maxSec);
    // сравниваем с моментом СЛЫШИМОСТИ ноты (планирование + outputLatency)
    this.dbgExpected += 1;
    const audible = time + this.outputLatency();
    const full = { time: audible, w, stepSec: ex.stepSec, level: ex.level, dynTol: p.dynTol, meta: ex.meta };
    this.expLog.push({ time: audible, stepSec: ex.stepSec, level: ex.level, meta: ex.meta });
    this.expFull.push(full);
    this.matcher.addExpected(full);
  }

  // ───────── расписания ─────────
  private clickBarTicks(): number { return barTicks(this.pattern.meter); }

  private buildClickBar(): LoopSchedule<ClickPayload> {
    const loopTicks = this.clickBarTicks();
    return { loopTicks, ppqn: TIMING.PPQ, events: this.clickEvents(loopTicks) };
  }

  private clickEvents(totalTicks: number): Array<SchedEvent<ClickPayload>> {
    const bar = this.clickBarTicks();
    const map = new Map<number, Hit[]>();
    for (let base = 0; base < totalTicks; base += bar) {
      for (const n of this.pattern.notes) {
        const local = base + n.tick;
        if (local >= totalTicks || n.tick >= bar) continue;
        const buf = this.pool.buffer(n.voice, n.level);
        if (buf) push(map, local, { buffer: buf, bus: 'master' });
      }
    }
    return toEvents(map);
  }

  private buildSegment(iter: Iter, targets: Targets): ProgramSegment<ClickPayload> {
    if (iter.phase === 'countin') {
      const loopTicks = this.clickBarTicks();
      return {
        schedule: { loopTicks, ppqn: TIMING.PPQ, events: this.clickEvents(loopTicks) },
        bpm: iter.bpm, meta: { iter, segTicks: loopTicks, targetBar: loopTicks } satisfies SegMeta,
      };
    }
    // seg | segcountin
    const target = targets.get(iter.target);
    const targetBar = target ? barTicks(target.meter) : this.clickBarTicks();
    const segTicks = iter.bars * targetBar;
    const map = new Map<number, Hit[]>();
    for (const ev of this.clickEvents(segTicks)) map.set(ev.tick, [...(map.get(ev.tick) ?? []), ...ev.payload]);
    if (target) {
      const checked = iter.phase === 'seg';                  // проверяем только реальный сегмент
      const sound = this.guideOn && (iter.phase === 'segcountin' || this.guideMode === 'all');
      this.addGuide(map, target, { lap: iter.lap, segIndex: iter.segIndex, bars: iter.bars, bpm: iter.bpm }, targetBar, segTicks, sound, checked);
      if (checked && this.checkActive && target.notes.length) {
        let minStep = Infinity;
        for (const n of target.notes) { const st = stepTicks(parseGridKey(n.grid)); if (st < minStep) minStep = st; }
        const MS = 1000;
        const refr = Math.min(DETECTOR.REFRACTORY_MAX_MS,
          Math.max(DETECTOR.REFRACTORY_MIN_MS, minStep * secPerTick(iter.bpm) * DETECTOR.REFRACTORY_FRAC * MS));
        this.hintCb?.(refr);
      }
    }
    return {
      schedule: { loopTicks: segTicks, ppqn: TIMING.PPQ, events: toEvents(map) },
      bpm: iter.bpm, meta: { iter, segTicks, targetBar } satisfies SegMeta,
    };
  }

  private addGuide(
    map: Map<number, Hit[]>, target: Pattern,
    seg: { lap: number; segIndex: number; bars: number; bpm: number },
    targetBar: number, segTicks: number, sound: boolean, checked: boolean,
  ): void {
    if (!sound && !checked) return;
    const g = this.pool.guide();
    const spt = secPerTick(seg.bpm);
    const gaps = halfGaps(target.notes.map((n) => n.tick), targetBar);
    for (let b = 0; b < seg.bars; b++) {
      for (const n of target.notes) {
        const local = b * targetBar + n.tick;
        if (local >= segTicks) continue;
        const hit: Hit = { bus: 'guide' };
        if (sound) hit.buffer = g;
        if (checked) {
          const step = stepTicks(parseGridKey(n.grid));
          hit.expect = {
            stepSec: step * spt,
            maxSec: (gaps.get(n.tick) ?? step / 2) * spt,
            level: n.level,
            meta: { lap: seg.lap, segIndex: seg.segIndex, barInSeg: b, noteTick: n.tick },
          };
        }
        push(map, local, hit);
      }
    }
  }

  // ───────── транспорт/правки ─────────
  refresh(): void { if (!this.program) this.transport.setSchedule(this.buildClickBar()); }
  setBpm(bpm: number): void { this.pattern.bpm = bpm; this.transport.setBpm(bpm); }
  setMaster(m: number): void { this.pattern.master = m; this.master.gain.value = m; }
  setGuide(on: boolean, vol: number): void { this.guideOn = on; this.guideGain.gain.value = on ? vol : 0; }
  guideEnabled(): boolean { return this.guideOn; }
  setGuideMode(m: 'all' | 'countin'): void { this.guideMode = m; }
  async resume(): Promise<void> { if (this.ctx.state !== 'running') await this.ctx.resume(); }

  async play(): Promise<void> {
    await this.resume();
    this.program = null;
    this.transport.setProgram(null);
    this.transport.setSchedule(this.buildClickBar());
    this.probe.reset();
    this.transport.start();
  }

  /** Прослушать цель: один такт клика (натянут на такт цели) + ноты цели звуком гайда
   *  на мастере (слышно независимо от вкл/выкл гайда), зациклено. Для проверки, что натыкал. */
  async previewTarget(target: Pattern): Promise<void> {
    await this.resume();
    this.program = null;
    this.transport.setProgram(null);
    const loopTicks = barTicks(target.meter);
    const map = new Map<number, Hit[]>();
    for (const ev of this.clickEvents(loopTicks)) map.set(ev.tick, [...(map.get(ev.tick) ?? []), ...ev.payload]);
    const g = this.pool.guide();
    for (const n of target.notes) { if (n.tick < loopTicks) push(map, n.tick, { buffer: g, bus: 'master' }); }
    this.transport.setSchedule({ loopTicks, ppqn: TIMING.PPQ, events: toEvents(map) });
    this.probe.reset();
    this.transport.start();
  }

  async playChain(chain: Chain, targets: Targets): Promise<void> {
    await this.resume();
    if (this.checkActive) this.resetCheck();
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

  chainPosition(): { meta: SegMeta; barInSeg: number; tickInBar: number } | null {
    if (!this.program || !this.curMeta) return null;
    const pos = this.transport.positionTick();
    const tb = this.curMeta.targetBar;
    const barInSeg = Math.floor(pos / tb);
    return { meta: this.curMeta, barInSeg, tickInBar: pos - barInSeg * tb };
  }

  onSegment(cb: (meta: SegMeta | null) => void): void { this.segCb = cb; }
  /** Подсказка детектору: рефрактерный период под сетку текущего сегмента. */
  onDetectorHint(cb: (refractoryMs: number) => void): void { this.hintCb = cb; }
  onEnd(cb: () => void): void { this.endCb = cb; }

  // ───────── проверка ─────────
  setCheckActive(on: boolean): void { this.checkActive = on; if (!on) this.resetCheck(); }
  setStrictness(i: number): void { this.strictnessIdx = i; }
  setDynCheck(on: boolean): void { this.dynCheck = on; }
  resetCheck(): void { this.matcher.reset(); this.dynRange.reset(); this.dbgExpected = 0; this.dbgHits = 0; this.dbgDropped = 0; this.expLog = []; this.expFull = []; }
  onResult(cb: (r: Result) => void): void { this.resultCb = cb; }

  /** Удар игрока: time в шкале ctx, peakDb для динамики (микрофон). */
  onPlayerHit(time: number, peakDb?: number): void {
    if (!this.checkActive) return;
    // проверяем только когда есть ожидаемые ноты (во время отсчёта/превью их нет)
    if (this.matcher.pendingCount() === 0) { this.dbgDropped += 1; return; }
    this.dbgHits += 1;
    let level: number | undefined;
    if (this.dynCheck && peakDb !== undefined) { this.dynRange.add(peakDb); level = this.dynRange.toLevel(peakDb); }
    const r = this.matcher.onHit(time, level);
    this.resultCb?.(r);
  }

  /** Вызвать из rAF: закрыть окна прошедших нот (пропуски). */
  pollMisses(): void {
    if (!this.checkActive) return;
    for (const r of this.matcher.collectMisses(this.ctx.currentTime)) this.resultCb?.(r);
  }

  report(): ReturnType<typeof buildReport> { return buildReport(this.matcher.results()); }
  checkResults(): Result[] { return this.matcher.results(); }
  expectedLog(): Array<{ time: number; stepSec: number; level?: number; meta: SegPos }> { return this.expLog.slice(); }
  expectedFull(): Array<Omit<Expected, 'id'>> { return this.expFull.slice(); }
  outputLatencySec(): number { return this.outputLatency(); }
  /** Калибровка: собрать времена сыгранных долей. */
  beginCalib(): void { this.calibBeats = []; }
  endCalib(): number[] { const b = this.calibBeats ?? []; this.calibBeats = null; return b; }
  checkDebug(): string {
    let hit = 0, extra = 0, miss = 0;
    for (const r of this.matcher.results()) { if (r.kind === 'hit') hit++; else if (r.kind === 'extra') extra++; else miss++; }
    return `ожид ${this.dbgExpected} · удар→матч ${this.dbgHits} (вне нот ${this.dbgDropped}) · попад ${hit} · лишн ${extra} · мимо ${miss}`;
  }

  /** Перевод performance.now()-времени в время AudioContext. */
  perfToCtx(perfMs: number): number {
    const MS = 1000;
    return this.ctx.currentTime - (performance.now() - perfMs) / MS;
  }

  // ── Диагностика (H1 закрыта в пользу самописного планировщика) ──
  probeStats(): ProbeStats { return this.probe.stats(); }
  resetProbe(): void { this.probe.reset(); }

  // ── Сэмпл ──
  async loadSample(data: ArrayBuffer): Promise<void> { await this.pool.loadSample(data); this.refresh(); }
  hasSample(): boolean { return this.pool.hasSample(); }
  clearSample(): void { this.pool.clearSample(); this.refresh(); }
  setClickSound(on: boolean): void { this.pool.setClickMode(on); this.refresh(); }
  clickSoundOn(): boolean { return this.pool.clickModeOn(); }
}

function push(map: Map<number, Hit[]>, tick: number, hit: Hit): void {
  const arr = map.get(tick); if (arr) arr.push(hit); else map.set(tick, [hit]);
}
function toEvents(map: Map<number, Hit[]>): Array<SchedEvent<ClickPayload>> {
  return [...map.entries()].map(([tick, payload]) => ({ tick, payload })).sort((a, b) => a.tick - b.tick);
}
/** Половина расстояния до ближайшей соседней ноты (с заворотом по такту), в тиках. */
function halfGaps(ticks: number[], bar: number): Map<number, number> {
  const out = new Map<number, number>();
  const sorted = [...new Set(ticks)].sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 1) { out.set(sorted[0]!, bar / 2); return out; }
  for (let i = 0; i < n; i++) {
    const cur = sorted[i]!;
    const prev = i === 0 ? sorted[n - 1]! - bar : sorted[i - 1]!;
    const next = i === n - 1 ? sorted[0]! + bar : sorted[i + 1]!;
    out.set(cur, Math.min(cur - prev, next - cur) / 2);
  }
  return out;
}

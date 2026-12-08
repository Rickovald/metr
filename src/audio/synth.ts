/**
 * Синтез голосов и пул буферов [голос][уровень] (ADR-4).
 * Рендер и обработка сэмпла — чистые функции (тестируются без браузера).
 * Пул буферов строится на AudioContext.
 */
import { SOUND, LEVEL, GUIDE } from '../config/constants';
import { SAMPLE_VOICE, BEEP_VOICES } from '../core/pattern';
import { decodeClickLayers, CLICK_SAMPLE_RATE } from './click-sample';

const DB_DIV = 20;
const TWO_PI = Math.PI * 2;

/** Линейное усиление для уровня 0..5. 0 → тишина; 5 → 1.0 (0 дБ). */
export function levelGain(level: number): number {
  if (level <= LEVEL.MIN) return 0;
  const db = LEVEL.BASE_DB + (level - 1) * LEVEL.STEP_DB;
  return Math.pow(10, db / DB_DIV);
}

/** Рендер одного бипа: синус с короткой атакой/спадом. Пик ≈ 1. */
export function renderBeep(freq: number, durMs: number, sampleRate: number): Float32Array {
  const MS = 1000;
  const n = Math.max(1, Math.floor((durMs / MS) * sampleRate));
  const out = new Float32Array(n);
  const atk = Math.max(1, Math.floor(SOUND.ATTACK_S * sampleRate));
  const rel = Math.max(1, Math.floor(SOUND.RELEASE_S * sampleRate));
  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < atk) env = i / atk;
    else if (i > n - rel) env = Math.max(0, (n - i) / rel);
    out[i] = Math.sin(TWO_PI * freq * (i / sampleRate)) * env;
  }
  return out;
}

/** Свести многоканальный сэмпл в моно усреднением. */
export function monoMix(channels: Float32Array[]): Float32Array {
  const first = channels[0];
  if (!first) return new Float32Array(0);
  if (channels.length === 1) return first;
  const n = first.length;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const ch of channels) s += ch[i] ?? 0;
    out[i] = s / channels.length;
  }
  return out;
}

/** Обрезать до maxS секунд. */
export function trimTo(buf: Float32Array, sampleRate: number, maxS: number): Float32Array {
  const max = Math.floor(sampleRate * maxS);
  return buf.length > max ? buf.subarray(0, max) : buf;
}

/** Нормализовать по пику к целевому уровню. */
export function normalizePeak(buf: Float32Array, target: number): Float32Array {
  let peak = 0;
  for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i] ?? 0); if (a > peak) peak = a; }
  if (peak === 0) return buf;
  const g = target / peak;
  const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = (buf[i] ?? 0) * g;
  return out;
}

/** Пул буферов голос×уровень. Уровень 0 не озвучивается (buffer = null). */
export class VoicePool {
  private pool: Array<Array<AudioBuffer | null>> = [];
  private sample: Array<AudioBuffer | null> | null = null;
  private click: Array<AudioBuffer | null>;
  private clickMode = false;
  private guideBuf: AudioBuffer;

  constructor(private ctx: BaseAudioContext) {
    this.buildBeeps();
    this.click = this.makeClickLevels(decodeClickLayers(), CLICK_SAMPLE_RATE);
    this.guideBuf = this.makeBuffer(renderBeep(GUIDE.FREQ, GUIDE.DUR_MS, ctx.sampleRate), 1);
  }

  /** Буфер guide-щелчка цели (громкость задаётся отдельной шиной). */
  guide(): AudioBuffer { return this.guideBuf; }

  private buildBeeps(): void {
    for (let v = 0; v < BEEP_VOICES; v++) {
      const spec = SOUND.VOICES[v];
      if (!spec) continue;
      const base = renderBeep(spec.freq, spec.durMs, this.ctx.sampleRate);
      this.pool[v] = this.makeLevels(base);
    }
  }

  /** Для базового Float32Array делает буферы уровней 1..5 (индекс = уровень). rate — частота сэмпла. */
  private makeLevels(base: Float32Array, rate?: number): Array<AudioBuffer | null> {
    const levels: Array<AudioBuffer | null> = [null]; // индекс 0 не используется
    for (let L = 1; L <= LEVEL.MAX; L++) levels[L] = this.makeBuffer(base, levelGain(L), rate);
    return levels;
  }

  /** Клик с велосити-слоями: уровень L (1..MAX) берёт свой слой (L-1), громкость — levelGain. */
  private makeClickLevels(layers: Float32Array[], rate: number): Array<AudioBuffer | null> {
    const levels: Array<AudioBuffer | null> = [null];
    const last = layers[layers.length - 1];
    for (let L = 1; L <= LEVEL.MAX; L++) {
      const base = layers[L - 1] ?? last;
      levels[L] = base ? this.makeBuffer(base, levelGain(L), rate) : null;
    }
    return levels;
  }

  /** Создать моно-буфер из Float32Array с усилением g. rate — частота буфера (по умолчанию контекст). */
  private makeBuffer(base: Float32Array, g: number, rate?: number): AudioBuffer {
    const buf = this.ctx.createBuffer(1, base.length, rate ?? this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < base.length; i++) data[i] = (base[i] ?? 0) * g;
    return buf;
  }

  buffer(voice: number, level: number): AudioBuffer | null {
    if (level <= LEVEL.MIN) return null;
    if (voice === SAMPLE_VOICE) return this.sample?.[level] ?? null;
    if (this.clickMode) return this.click[level] ?? null; // GP-клик вместо синтетических бипов
    return this.pool[voice]?.[level] ?? null;
  }

  /** Переключить синтетические бипы на встроенный GP-клик (и обратно). */
  setClickMode(on: boolean): void { this.clickMode = on; }
  clickModeOn(): boolean { return this.clickMode; }

  hasSample(): boolean { return this.sample !== null; }

  async loadSample(data: ArrayBuffer): Promise<void> {
    const decoded = await (this.ctx as AudioContext).decodeAudioData(data);
    const chans: Float32Array[] = [];
    for (let c = 0; c < decoded.numberOfChannels; c++) chans.push(decoded.getChannelData(c));
    let mono = monoMix(chans);
    mono = trimTo(mono, decoded.sampleRate, SOUND.SAMPLE_MAX_S);
    mono = normalizePeak(mono, SOUND.SAMPLE_PEAK);
    this.sample = this.makeLevels(mono);
  }

  clearSample(): void { this.sample = null; }
}

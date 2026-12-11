/**
 * Детектор атак: лог-сжатая магнитуда → ненормированный спектральный поток (half-wave) →
 * адаптивный порог (скользящее среднее + K·σ) → пик-пикинг с рефрактерным периодом.
 *
 * Порог строится по НЕДАВНЕЙ истории самого потока, поэтому сам масштабируется под громкость:
 * в тихих отдельных щипках базовый поток низкий — ловятся слабые атаки; в громком плотном легато
 * базовый поток высокий — срабатывает только всплеск над ним (атака новой ноты), а ровный сустейн,
 * лёгкий шум и затухание потока не дают (поток ≈0 между атаками). Лог-сжатие убирает зависимость
 * от абсолютной громкости и гасит клиппинг. ADR-5.
 */
import { DETECTOR } from '../../config/constants';

export interface Onset { time: number; peak: number; } // time в секундах (шкала входа), peak линейный

/** Итеративный radix-2 FFT (in-place, комплексный). */
class FFT {
  private rev: Uint32Array;
  private cos: Float32Array;
  private sin: Float32Array;
  constructor(public n: number) {
    const bits = Math.round(Math.log2(n));
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let x = i, r = 0;
      for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
      this.rev[i] = r;
    }
    const half = n >> 1;
    this.cos = new Float32Array(half);
    this.sin = new Float32Array(half);
    for (let i = 0; i < half; i++) { const a = (-2 * Math.PI * i) / n; this.cos[i] = Math.cos(a); this.sin[i] = Math.sin(a); }
  }
  transform(re: Float32Array, im: Float32Array): void {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const j = this.rev[i]!;
      if (j > i) { const tr = re[i]!; re[i] = re[j]!; re[j] = tr; const ti = im[i]!; im[i] = im[j]!; im[j] = ti; }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let k = 0; k < half; k++) {
          const tw = k * step;
          const c = this.cos[tw]!, s = this.sin[tw]!;
          const a = i + k, b = a + half;
          const xr = re[b]!, xi = im[b]!;
          const tr = xr * c - xi * s, ti = xr * s + xi * c;
          re[b] = re[a]! - tr; im[b] = im[a]! - ti;
          re[a] = re[a]! + tr; im[a] = im[a]! + ti;
        }
      }
    }
  }
}

export class OnsetDetector {
  private readonly size: number = DETECTOR.FFT;
  private readonly hop: number = DETECTOR.HOP;
  private readonly bins: number;
  private fft: FFT;
  private win: Float32Array;
  private ring: Float32Array;
  private pos = 0;
  private filled = 0;
  private sinceHop = 0;
  private re: Float32Array;
  private im: Float32Array;
  private prevMag: Float32Array;
  private curMag: Float32Array;
  private whEnv: Float32Array;
  private fluxRing: Float32Array;
  private scratch: Float32Array;
  private fluxPos = 0;
  private fluxCount = 0;
  private histLen: number;
  private cachedThr = Infinity;
  private sinceThr = 0;
  private f2 = 0;
  private f1 = 0;
  private t1 = 0;
  private peak1 = 0;
  private lastOnset = -1e9;
  private refractoryMs: number = DETECTOR.REFRACTORY_MS;

  constructor(private sampleRate: number, private sens: number = DETECTOR.SENS_DEFAULT) {
    this.fft = new FFT(this.size);
    this.win = new Float32Array(this.size);
    for (let i = 0; i < this.size; i++) this.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (this.size - 1));
    this.ring = new Float32Array(this.size);
    this.re = new Float32Array(this.size);
    this.im = new Float32Array(this.size);
    this.bins = this.size >> 1;
    this.prevMag = new Float32Array(this.bins);
    this.curMag = new Float32Array(this.bins);
    this.whEnv = new Float32Array(this.bins).fill(DETECTOR.WH_FLOOR);
    const framesPerSec = sampleRate / this.hop;
    this.histLen = Math.max(8, Math.round((DETECTOR.THRESH_WINDOW_MS / 1000) * framesPerSec));
    this.fluxRing = new Float32Array(this.histLen);
    this.scratch = new Float32Array(this.histLen);
  }

  setSensitivity(s: number): void { this.sens = s; }
  setRefractory(ms: number): void { this.refractoryMs = ms; }

  /** Подать блок сэмплов. blockStartTime — время начала блока (сек). Возвращает атаки. */
  process(block: Float32Array, blockStartTime: number): Onset[] {
    const out: Onset[] = [];
    for (let i = 0; i < block.length; i++) {
      this.ring[this.pos] = block[i]!;
      this.pos = this.pos + 1 >= this.size ? 0 : this.pos + 1;
      if (this.filled < this.size) this.filled++;
      this.sinceHop++;
      if (this.sinceHop >= this.hop && this.filled >= this.size) {
        this.sinceHop = 0;
        this.analyze(blockStartTime + (i + 1) / this.sampleRate, out);
      }
    }
    return out;
  }

  private analyze(frameTime: number, out: Onset[]): void {
    let peak = 0;
    let idx = this.pos;
    for (let k = 0; k < this.size; k++) {
      const x = this.ring[idx]!;
      const a = x < 0 ? -x : x; if (a > peak) peak = a;
      this.re[k] = x * this.win[k]!;
      this.im[k] = 0;
      idx = idx + 1 >= this.size ? 0 : idx + 1;
    }
    this.fft.transform(this.re, this.im);
    // Adaptive whitening: каждый бин нормируем на свой недавний пик-конверт (спадает WH_DECAY,
    // снизу WH_FLOOR). Поток перестаёт зависеть от громкости, атаки в плотном звуке не тонут.
    for (let k = 1; k < this.bins; k++) {
      const rr = this.re[k]!, ii = this.im[k]!;
      const mag = Math.sqrt(rr * rr + ii * ii);
      const env = Math.max(mag, Math.max(DETECTOR.WH_FLOOR, this.whEnv[k]! * DETECTOR.WH_DECAY));
      this.whEnv[k] = env;
      this.curMag[k] = mag / env;
    }
    // SuperFlux: прирост бина относительно МАКСИМУМА соседних бинов прошлого кадра (радиус MU).
    // Гасит сползание спектра (вибрато/утечку клиппинга), оставляя настоящие атаки.
    const mu = DETECTOR.MU;
    let flux = 0;
    for (let k = 1; k < this.bins; k++) {
      let ref = 0;
      const lo = k - mu < 1 ? 1 : k - mu;
      const hi = k + mu >= this.bins ? this.bins - 1 : k + mu;
      for (let j = lo; j <= hi; j++) { const v = this.prevMag[j]!; if (v > ref) ref = v; }
      const d = this.curMag[k]! - ref;
      if (d > 0) flux += d;
    }
    const tmp = this.prevMag; this.prevMag = this.curMag; this.curMag = tmp;
    this.pushFrame(flux, frameTime, peak, out);
  }

  /** Порог = max(FLUX_FLOOR, DELTA·медиана + K_STD·σ потока по окну), делится на чувствительность.
   *  Медиана robust к самим атакам и масштабируется под громкость. */
  private threshold(): number {
    const n = this.fluxCount;
    if (n < DETECTOR.MIN_HIST) return Infinity;
    // Пересчёт раз в THRESH_EVERY кадров: окно потока меняется медленно, а сортировка
    // каждый кадр — лишняя работа в аудио-потоке. Буферы переиспользуются (без аллокаций → без GC).
    if (this.sinceThr > 0 && this.cachedThr !== Infinity) { this.sinceThr--; return this.cachedThr; }
    this.sinceThr = DETECTOR.THRESH_EVERY - 1;
    const r = this.fluxRing, sc = this.scratch;
    let mean = 0;
    for (let i = 0; i < n; i++) { const v = r[i]!; sc[i] = v; mean += v; }
    mean /= n;
    let varr = 0; for (let i = 0; i < n; i++) { const d = r[i]! - mean; varr += d * d; } varr /= n;
    const view = sc.subarray(0, n); view.sort();
    const mid = n >> 1;
    const median = n % 2 ? view[mid]! : (view[mid - 1]! + view[mid]!) / 2;
    const adaptive = DETECTOR.DELTA * median + DETECTOR.K_STD * Math.sqrt(varr);
    this.cachedThr = Math.max(DETECTOR.FLUX_FLOOR, adaptive) / Math.max(0.0001, this.sens);
    return this.cachedThr;
  }

  /** Пик-пикинг с задержкой в один кадр: решение по среднему кадру f1 (локальный максимум). */
  private pushFrame(flux: number, time: number, peak: number, out: Onset[]): void {
    const MS = 1000;
    const thr = this.threshold();
    const isLocalMax = this.f1 >= this.f2 && this.f1 > flux;
    if (this.fluxCount >= DETECTOR.MIN_HIST && isLocalMax && this.f1 > thr
        && this.peak1 > DETECTOR.FLOOR && (this.t1 - this.lastOnset) * MS > this.refractoryMs) {
      this.lastOnset = this.t1;
      out.push({ time: this.t1, peak: this.peak1 });
    }
    this.f2 = this.f1;
    this.f1 = flux; this.t1 = time; this.peak1 = peak;
    this.fluxRing[this.fluxPos] = flux;
    this.fluxPos = this.fluxPos + 1 >= this.histLen ? 0 : this.fluxPos + 1;
    if (this.fluxCount < this.histLen) this.fluxCount++;
  }
}

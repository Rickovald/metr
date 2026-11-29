/**
 * Детектор атак по спектральному потоку с пик-пикингом. Чистое ядро (тестируется без браузера).
 * Реагирует на смену звука (новая нота/атака), а не на громкость: на ровном сустейне / лёгком шуме /
 * легато поток близок к нулю, всплеск — только в момент атаки/смены ноты. ADR-5.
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
  private fluxHist: number[] = [];
  private histLen: number;
  private f2 = 0;
  private f1 = 0;
  private t1 = 0;
  private peak1 = 0;
  private lastOnset = -1e9;
  private fluxPeak = 0;

  constructor(private sampleRate: number, private sens: number = DETECTOR.SENS_DEFAULT) {
    this.fft = new FFT(this.size);
    this.win = new Float32Array(this.size);
    for (let i = 0; i < this.size; i++) this.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (this.size - 1));
    this.ring = new Float32Array(this.size);
    this.re = new Float32Array(this.size);
    this.im = new Float32Array(this.size);
    this.bins = this.size >> 1;
    this.prevMag = new Float32Array(this.bins);
    const framesPerSec = sampleRate / this.hop;
    this.histLen = Math.max(8, Math.round((DETECTOR.THRESH_WINDOW_MS / 1000) * framesPerSec));
  }

  setSensitivity(s: number): void { this.sens = s; }

  /** Подать блок сэмплов. blockStartTime — время начала блока (сек). Возвращает атаки. */
  process(block: Float32Array, blockStartTime: number): Onset[] {
    const out: Onset[] = [];
    for (let i = 0; i < block.length; i++) {
      this.ring[this.pos] = block[i]!;
      this.pos = (this.pos + 1) % this.size;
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
    for (let k = 0; k < this.size; k++) {
      const x = this.ring[(this.pos + k) % this.size]!;
      const a = x < 0 ? -x : x; if (a > peak) peak = a;
      this.re[k] = x * this.win[k]!;
      this.im[k] = 0;
    }
    this.fft.transform(this.re, this.im);
    let flux = 0, total = 0;
    for (let k = 1; k < this.bins; k++) {
      const rr = this.re[k]!, ii = this.im[k]!; const mag = Math.sqrt(rr * rr + ii * ii);
      const d = mag - this.prevMag[k]!;
      if (d > 0) flux += d;
      total += mag;
      this.prevMag[k] = mag;
    }
    // нормированный поток: доля «нового» спектра. На ровном тоне ≈0 при любой громкости,
    // всплеск — только при смене звука (атака/новая нота).
    const EPS = 1e-6;
    this.pushFrame(flux / (total + EPS), frameTime, peak, out);
  }

  private threshold(): number {
    const h = this.fluxHist;
    if (h.length < 4) return Infinity;
    let mean = 0; for (const v of h) mean += v; mean /= h.length;
    let varr = 0; for (const v of h) varr += (v - mean) ** 2; varr /= h.length;
    const adaptive = mean + DETECTOR.K_STD * Math.sqrt(varr);
    const floor = Math.max(DETECTOR.FLUX_FLOOR, this.fluxPeak * DETECTOR.PEAK_MARGIN);
    return Math.max(floor, adaptive) / Math.max(0.0001, this.sens);
  }

  /** Пик-пикинг с задержкой в один кадр: решение по среднему кадру f1. */
  private pushFrame(flux: number, time: number, peak: number, out: Onset[]): void {
    const MS = 1000;
    this.fluxPeak = Math.max(flux, this.fluxPeak * DETECTOR.PEAK_DECAY);
    const thr = this.threshold();
    const isLocalMax = this.f1 >= this.f2 && this.f1 > flux;
    if (this.fluxHist.length >= 4 && isLocalMax && this.f1 > thr
        && this.peak1 > DETECTOR.FLOOR && (this.t1 - this.lastOnset) * MS > DETECTOR.REFRACTORY_MS) {
      this.lastOnset = this.t1;
      out.push({ time: this.t1, peak: this.peak1 });
    }
    this.f2 = this.f1;
    this.f1 = flux; this.t1 = time; this.peak1 = peak;
    this.fluxHist.push(flux);
    if (this.fluxHist.length > this.histLen) this.fluxHist.shift();
  }
}

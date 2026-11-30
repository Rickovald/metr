/** AudioWorkletProcessor-обёртка над OnsetDetector. Бандлится в строку (см. vite.config). */
import { OnsetDetector } from './onset-core';
import { REC } from '../../config/constants';

declare const sampleRate: number;
declare const currentTime: number;
declare const currentFrame: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare abstract class AudioWorkletProcessor { readonly port: MessagePort; constructor(); }

const DB_REF = 1e-9;
const LEVEL_EVERY = 1024;

class OnsetProcessor extends AudioWorkletProcessor {
  private det: OnsetDetector;
  private lvl = 0;
  private rec = false;
  private recBuf = new Float32Array(REC.CHUNK);
  private recPos = 0;
  constructor(options?: { processorOptions?: { sens?: number } }) {
    super();
    this.det = new OnsetDetector(sampleRate, options?.processorOptions?.sens ?? 1);
    this.port.onmessage = (e: MessageEvent): void => {
      const d = e.data as { sens?: number; rec?: boolean; refractoryMs?: number };
      if (d && d.sens !== undefined) this.det.setSensitivity(d.sens);
      if (d && d.refractoryMs !== undefined) this.det.setRefractory(d.refractoryMs);
      if (d && d.rec !== undefined) {
        this.rec = d.rec;
        this.recPos = 0;
        if (d.rec) this.port.postMessage({ type: 'recstart', startTime: currentTime });
      }
    };
  }
  /** Накопить записанные сэмплы и отправить пачками (копией, с передачей буфера). */
  private record(ch: Float32Array): void {
    for (let i = 0; i < ch.length; i++) {
      this.recBuf[this.recPos++] = ch[i]!;
      if (this.recPos >= this.recBuf.length) { this.flushRec(); }
    }
  }
  private flushRec(): void {
    if (this.recPos === 0) return;
    const out = this.recBuf.slice(0, this.recPos);
    this.recPos = 0;
    this.port.postMessage({ type: 'audio', samples: out }, [out.buffer]);
  }
  process(inputs: Float32Array[][]): boolean {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (const o of this.det.process(ch, currentTime)) {
      this.port.postMessage({ type: 'onset', time: o.time, peakDb: 20 * Math.log10(o.peak + DB_REF) });
    }
    if (this.rec) this.record(ch);
    let peak = 0;
    for (let i = 0; i < ch.length; i++) { const a = ch[i]! < 0 ? -ch[i]! : ch[i]!; if (a > peak) peak = a; }
    this.lvl = 0.8 * this.lvl + 0.2 * peak;
    if (currentFrame % LEVEL_EVERY === 0) this.port.postMessage({ type: 'level', level: Math.min(1, this.lvl * 3) });
    return true;
  }
}
registerProcessor('metr-onset', OnsetProcessor);

/**
 * Источник «Микрофон»: выбор системного входа (микрофон, аудиокарта) и конкретного
 * входа карты или всех входов сразу. Детектор атак — в AudioWorklet.
 */
import type { HitSource, PlayerHit } from './types';
import ONSET_SRC from 'virtual:onset-worklet';

const ONSET_NAME = 'metr-onset';

export interface InputDevice { deviceId: string; label: string; }

/** Список системных аудиовходов. Метки доступны только после разрешения на микрофон. */
export async function listInputs(): Promise<InputDevice[]> {
  const devs = await navigator.mediaDevices.enumerateDevices();
  return devs.filter((d) => d.kind === 'audioinput')
    .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Вход ${i + 1}` }));
}

/** Разовый запрос разрешения (чтобы появились метки устройств). */
export async function requestPermission(): Promise<void> {
  const s = await navigator.mediaDevices.getUserMedia({ audio: true });
  s.getTracks().forEach((t) => t.stop());
}

/** 'all' — свести все каналы входа; число — конкретный канал (вход карты). */
export type ChannelSel = 'all' | number;

export class MicSource implements HitSource {
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private url: string | null = null;
  private lvl = 0;
  private chCount = 1;
  private recChunks: Float32Array[] = [];
  private recStart = 0;
  private recOn = false;
  private static moduleReady = new WeakSet<AudioContext>();

  constructor(private ctx: AudioContext, private deviceId: string, private channel: ChannelSel, private sens: number) {}

  /** Доступен ли захват микрофона в этом контексте (https/localhost, не песочница). */
  static available(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function';
  }

  /** Число входных каналов выбранного устройства (после start). */
  channelCount(): number { return this.chCount; }

  async start(onHit: (h: PlayerHit) => void): Promise<void> {
    if (!MicSource.available()) {
      throw new Error('Захват микрофона недоступен: нужен https или localhost (и это не работает внутри предпросмотра-артефакта).');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: this.deviceId ? { exact: this.deviceId } : undefined,
        channelCount: { ideal: 32 }, echoCancellation: false, noiseSuppression: false, autoGainControl: false,
      },
    });
    if (!MicSource.moduleReady.has(this.ctx)) {
      const blob = new Blob([ONSET_SRC], { type: 'application/javascript' });
      this.url = URL.createObjectURL(blob);
      await this.ctx.audioWorklet.addModule(this.url);
      MicSource.moduleReady.add(this.ctx);
    }
    const track = this.stream.getAudioTracks()[0];
    this.chCount = Math.max(1, track?.getSettings().channelCount ?? 1);
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, ONSET_NAME, {
      numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1,
      channelCountMode: 'explicit', channelInterpretation: 'discrete',
      processorOptions: { sens: this.sens },
    });
    this.node.port.onmessage = (e: MessageEvent) => {
      const d = e.data;
      if (d.type === 'onset') onHit({ time: d.time, peakDb: d.peakDb });
      else if (d.type === 'level') this.lvl = d.level;
      else if (d.type === 'recstart') this.recStart = d.startTime;
      else if (d.type === 'audio' && this.recOn) this.recChunks.push(d.samples as Float32Array);
    };
    if (this.channel === 'all' || this.chCount <= 1) {
      this.src.connect(this.node);
    } else {
      this.splitter = this.ctx.createChannelSplitter(this.chCount);
      this.src.connect(this.splitter);
      this.splitter.connect(this.node, Math.min(this.chCount - 1, Math.max(0, this.channel)));
    }
  }

  /** Подсказка задержки входного тракта (сек), если браузер её даёт (MediaTrackSettings.latency). */
  inputLatencyHintSec(): number {
    const t = this.stream?.getAudioTracks()[0];
    const lat = (t?.getSettings() as { latency?: number } | undefined)?.latency;
    return typeof lat === 'number' && lat > 0 && lat < 1 ? lat : 0;
  }
  setSens(sens: number): void { this.sens = sens; this.node?.port.postMessage({ sens }); }
  setRefractory(ms: number): void { this.node?.port.postMessage({ refractoryMs: ms }); }

  stop(): void {
    try { this.src?.disconnect(); this.splitter?.disconnect(); this.node?.disconnect(); } catch { /* ignore */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.url) URL.revokeObjectURL(this.url);
    this.stream = null; this.src = null; this.node = null; this.splitter = null; this.url = null;
  }
  /** Начать запись моно-сигнала детектора (тот же сигнал, что анализируется). */
  startRecording(): void { this.recChunks = []; this.recStart = 0; this.recOn = true; this.node?.port.postMessage({ rec: true }); }
  /** Остановить запись и забрать сэмплы + время старта (в шкале AudioContext.currentTime) + sampleRate. */
  stopRecording(): { samples: Float32Array; startTime: number; sampleRate: number } {
    this.recOn = false; this.node?.port.postMessage({ rec: false });
    let n = 0; for (const c of this.recChunks) n += c.length;
    const all = new Float32Array(n); let o = 0;
    for (const c of this.recChunks) { all.set(c, o); o += c.length; }
    this.recChunks = [];
    return { samples: all, startTime: this.recStart, sampleRate: this.ctx.sampleRate };
  }
  level(): number { return this.lvl; }
}

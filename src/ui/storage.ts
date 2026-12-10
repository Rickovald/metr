/** Хранилище (localStorage) и обмен файлами. */
import type { ClickFile, Preset } from '../core/io';

const KEY_PATTERN = 'metr.pattern';
const KEY_PRESETS = 'metr.presets';

export function saveCurrent(file: ClickFile): void {
  try { localStorage.setItem(KEY_PATTERN, JSON.stringify(file)); } catch { /* quota */ }
}
export function loadCurrent(): unknown {
  const s = localStorage.getItem(KEY_PATTERN);
  return s ? safeParse(s) : null;
}
export function savePresets(list: Preset[]): void {
  try { localStorage.setItem(KEY_PRESETS, JSON.stringify(list)); } catch { /* quota */ }
}
export function loadPresets(): Preset[] {
  const s = localStorage.getItem(KEY_PRESETS);
  const v = s ? safeParse(s) : null;
  return Array.isArray(v) ? (v as Preset[]) : [];
}

export function saveJson(key: string, val: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* quota */ }
}
export function loadJson<T>(key: string): T | null {
  const s = localStorage.getItem(key);
  if (!s) return null;
  try { return JSON.parse(s) as T; } catch { return null; }
}

function safeParse(s: string): unknown { try { return JSON.parse(s); } catch { return null; } }

/** Скачать объект как JSON-файл. */
export function downloadJson(obj: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Прочитать выбранный пользователем JSON-файл. */
export function pickJsonFile(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'application/json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) { reject(new Error('Файл не выбран')); return; }
      const reader = new FileReader();
      reader.onload = () => { try { resolve(JSON.parse(String(reader.result))); } catch (e) { reject(e); } };
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    };
    input.click();
  });
}

/** Выбрать несколько JSON-файлов разом (массовый импорт). Возвращает имя + разобранные данные (data=null, если не JSON). */
export function pickJsonFiles(): Promise<Array<{ name: string; data: unknown }>> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'application/json,.json'; input.multiple = true;
    input.onchange = () => {
      const files = Array.from(input.files ?? []);
      if (!files.length) { reject(new Error('Файлы не выбраны')); return; }
      Promise.all(files.map((f) => f.text().then((t) => {
        let data: unknown = null;
        try { data = JSON.parse(t); } catch { data = null; }
        return { name: f.name, data };
      }))).then(resolve, reject);
    };
    input.click();
  });
}

/** Прочитать выбранный аудиофайл как ArrayBuffer (для сэмпла). */
export function pickAudioFile(): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'audio/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) { reject(new Error('Файл не выбран')); return; }
      file.arrayBuffer().then(resolve, reject);
    };
    input.click();
  });
}

/** Скачать моно Float32 как 16-бит PCM WAV. */
export function downloadWav(samples: Float32Array, sampleRate: number, filename: string): void {
  const BYTES = 2, HDR = 44, FULL = 0x7fff, PCM = 1, MONO = 1, BITS = 16;
  const buf = new ArrayBuffer(HDR + samples.length * BYTES);
  const v = new DataView(buf);
  const str = (off: number, s2: string): void => { for (let i = 0; i < s2.length; i++) v.setUint8(off + i, s2.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, HDR - 8 + samples.length * BYTES, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, HDR - 28, true); v.setUint16(20, PCM, true); v.setUint16(22, MONO, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * BYTES, true); v.setUint16(32, BYTES, true); v.setUint16(34, BITS, true);
  str(36, 'data'); v.setUint32(40, samples.length * BYTES, true);
  let o = HDR;
  for (let i = 0; i < samples.length; i++) { let x = samples[i]!; x = x > 1 ? 1 : x < -1 ? -1 : x; v.setInt16(o, Math.round(x * FULL), true); o += BYTES; }
  const blob = new Blob([buf], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Хранилище (localStorage) и обмен файлами. */
import type { ClickFile, Preset } from '../core/io';

const KEY_PATTERN = 'metr.pattern';
const KEY_PRESETS = 'metr.presets';
const KEY_TRANSPORT = 'metr.transport';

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
export function saveTransport(kind: string): void {
  try { localStorage.setItem(KEY_TRANSPORT, kind); } catch { /* quota */ }
}
export function loadTransport(): string | null { return localStorage.getItem(KEY_TRANSPORT); }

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
    input.type = 'file';
    input.accept = 'application/json,.json';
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

/** Прочитать выбранный аудиофайл как ArrayBuffer (для сэмпла). */
export function pickAudioFile(): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) { reject(new Error('Файл не выбран')); return; }
      file.arrayBuffer().then(resolve, reject);
    };
    input.click();
  });
}

// ── Универсальные JSON-ключи (цели, цепочки, состояние UI) ──
export function saveJson(key: string, val: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* quota */ }
}
export function loadJson<T>(key: string): T | null {
  const s = localStorage.getItem(key);
  if (!s) return null;
  try { return JSON.parse(s) as T; } catch { return null; }
}

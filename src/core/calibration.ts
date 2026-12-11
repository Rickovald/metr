/**
 * Калибровка задержки ввода по ФАКТИЧЕСКИМ временам долей.
 * Для каждого удара берём ближайшую слышимую долю (audioTime доли + outputLatency) и
 * считаем отклонение; медиана с отбросом выбросов (MAD) → смещение. Чистая функция.
 * (Старый modulo-подход был сломан: фаза сетки не привязана к нулю часов AudioContext.)
 */
import { LATENCY } from '../config/constants';

const MS = 1000;

export interface Calib { offsetSec: number; spreadMs: number; n: number; }

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** Ближайшее к x значение в отсортированном по возрастанию массиве. */
function nearest(sortedAsc: number[], x: number): number {
  const n = sortedAsc.length;
  if (x <= sortedAsc[0]!) return sortedAsc[0]!;
  if (x >= sortedAsc[n - 1]!) return sortedAsc[n - 1]!;
  let lo = 0, hi = n - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1; const v = sortedAsc[mid]!;
    if (v === x) return v;
    if (v < x) lo = mid + 1; else hi = mid - 1;
  }
  const a = sortedAsc[hi] ?? sortedAsc[0]!, b = sortedAsc[lo] ?? a;
  return Math.abs(a - x) <= Math.abs(b - x) ? a : b;
}

/**
 * onsets — времена ударов (ctx, сек); beats — времена ЗАПЛАНИРОВАННЫХ долей (ctx, сек);
 * outLatSec — задержка вывода (доля слышна на столько позже планирования).
 * offsetSec добавляется к времени удара, чтобы попасть в долю.
 */
export function computeOffsetFromBeats(onsets: number[], beats: number[], outLatSec: number): Calib {
  if (onsets.length < 2 || beats.length < 1) return { offsetSec: 0, spreadMs: 0, n: onsets.length };
  const audible = beats.map((b) => b + outLatSec).sort((a, c) => a - c);
  const devs = onsets.map((o) => o - nearest(audible, o));
  const med = median(devs);
  const mad = median(devs.map((d) => Math.abs(d - med))) || 1e-6;
  const kept = devs.filter((d) => Math.abs(d - med) <= LATENCY.OUTLIER_K * mad);
  const use = kept.length ? kept : devs;
  const fin = median(use);
  const spread = median(use.map((d) => Math.abs(d - fin))) * MS;
  return { offsetSec: -fin, spreadMs: spread, n: use.length };
}

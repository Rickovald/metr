/**
 * Калибровка задержки ввода. Самовыравнивание: берём остатки времён ударов по модулю
 * периода доли (не нужна абсолютная фаза), медиана с отбросом выбросов (MAD) → смещение.
 * Чистая функция.
 */
import { LATENCY } from '../config/constants';

const MS = 1000;

export interface Calib { offsetSec: number; spreadMs: number; n: number; }

/** Остаток, центрированный в [-P/2, P/2]. */
function centered(t: number, p: number): number {
  let r = ((t % p) + p) % p;
  if (r > p / 2) r -= p;
  return r;
}

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * tapTimes — времена ударов (сек, любая общая шкала); periodSec — длительность доли.
 * Возвращает offsetSec: добавляется к времени удара, чтобы попасть в долю.
 */
export function computeOffset(tapTimes: number[], periodSec: number): Calib {
  const res = tapTimes.map((t) => centered(t, periodSec));
  if (res.length < 2) return { offsetSec: 0, spreadMs: 0, n: res.length };
  const med = median(res);
  const mad = median(res.map((r) => Math.abs(r - med))) || 1e-6;
  const kept = res.filter((r) => Math.abs(r - med) <= LATENCY.OUTLIER_K * mad);
  const finalMed = median(kept.length ? kept : res);
  const spread = median((kept.length ? kept : res).map((r) => Math.abs(r - finalMed))) * MS;
  // игрок стучит на finalMed позже доли → компенсируем вычитанием
  return { offsetSec: -finalMed, spreadMs: spread, n: kept.length || res.length };
}

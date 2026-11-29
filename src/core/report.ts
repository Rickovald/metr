/** Агрегаты отчёта по сегментам и кругам. Чистая функция над результатами matcher. */
import type { Result } from './matcher';

const MS = 1000;

export interface SegReport {
  lap: number; segIndex: number;
  exact: number; close: number; edge: number; miss: number; extra: number;
  meanDevMs: number; sdDevMs: number;
  dynOk: number; dynChecked: number;
}
export interface Totals {
  exact: number; close: number; edge: number; miss: number; extra: number;
  meanDevMs: number; sdDevMs: number; dynOk: number; dynChecked: number;
  notes: number; hitRate: number;
}

function key(r: Result): string { return `${r.meta?.lap ?? -1}:${r.meta?.segIndex ?? -1}`; }

export function buildReport(results: Result[]): { segments: SegReport[]; totals: Totals } {
  const groups = new Map<string, Result[]>();
  for (const r of results) {
    const k = key(r);
    const arr = groups.get(k); if (arr) arr.push(r); else groups.set(k, [r]);
  }
  const segments: SegReport[] = [];
  for (const arr of groups.values()) {
    const first = arr.find((r) => r.meta);
    segments.push(aggregate(arr, first?.meta?.lap ?? 0, first?.meta?.segIndex ?? 0));
  }
  segments.sort((a, b) => a.lap - b.lap || a.segIndex - b.segIndex);
  return { segments, totals: aggregateTotals(results) };
}

function devStats(hits: Result[]): { mean: number; sd: number } {
  const devs = hits.filter((r) => r.devSec !== undefined).map((r) => (r.devSec as number) * MS);
  if (!devs.length) return { mean: 0, sd: 0 };
  const mean = devs.reduce((a, b) => a + b, 0) / devs.length;
  const varr = devs.reduce((a, b) => a + (b - mean) ** 2, 0) / devs.length;
  return { mean, sd: Math.sqrt(varr) };
}

function counts(arr: Result[]) {
  const c = { exact: 0, close: 0, edge: 0, miss: 0, extra: 0, dynOk: 0, dynChecked: 0 };
  for (const r of arr) {
    if (r.kind === 'extra') c.extra++;
    else if (r.kind === 'miss') c.miss++;
    else if (r.kind === 'hit') {
      if (r.klass === 'exact') c.exact++;
      else if (r.klass === 'close') c.close++;
      else c.edge++;
      if (r.dyn !== undefined) { c.dynChecked++; if (r.dyn === 'ok') c.dynOk++; }
    }
  }
  return c;
}

function aggregate(arr: Result[], lap: number, segIndex: number): SegReport {
  const c = counts(arr);
  const { mean, sd } = devStats(arr.filter((r) => r.kind === 'hit'));
  return { lap, segIndex, ...c, meanDevMs: mean, sdDevMs: sd };
}

function aggregateTotals(results: Result[]): Totals {
  const c = counts(results);
  const { mean, sd } = devStats(results.filter((r) => r.kind === 'hit'));
  const notes = c.exact + c.close + c.edge + c.miss;
  const hit = c.exact + c.close + c.edge;
  return { ...c, meanDevMs: mean, sdDevMs: sd, notes, hitRate: notes ? hit / notes : 0 };
}

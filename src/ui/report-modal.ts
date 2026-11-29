/** Модалка итогового отчёта: итоги, гистограмма, полосы отклонений по каждому сегменту, экспорт. */
import { el } from './dom';
import type { Result } from '../core/matcher';
import type { buildReport } from '../core/report';

type Report = ReturnType<typeof buildReport>;
const MS = 1000;
const COL = {
  exact: '#2fae57', close: '#ffc40c', edge: '#ff9a3c', miss: '#ff5a3c', extra: '#b06cff',
  early: '#3aa0ff', late: '#ff8a3c', mid: '#45566b',
};

export function showReportModal(report: Report, results: Result[], onExport: () => void): void {
  const t = report.totals;
  const pctHit = Math.round(t.hitRate * 100);
  const histo = el('canvas', { class: 'histo', width: 520, height: 120 }) as HTMLCanvasElement;

  const rows = report.segments.map((s) =>
    el('tr', {}, [
      td(`${s.lap + 1}`), td(`${s.segIndex + 1}`),
      td(String(s.exact), 'good'), td(String(s.close)), td(String(s.edge)),
      td(String(s.miss), 'bad'), td(String(s.extra), 'bad'),
      td(fmt(s.meanDevMs)), td(fmt(s.sdDevMs)),
      td(s.dynChecked ? `${Math.round((s.dynOk / s.dynChecked) * 100)}%` : '—'),
    ]));
  const table = el('table', { class: 'report-table' }, [
    el('thead', {}, [el('tr', {}, ['Круг', 'Сегм.', 'Точно', 'Близко', 'Грань', 'Проп.', 'Лишн.', 'Сдвиг мс', 'SD мс', 'Динам.'].map((h) => el('th', {}, [h])))]),
    el('tbody', {}, rows),
  ]);

  const summary = el('div', { class: 'report-summary' }, [
    el('b', {}, [`Попадания: ${pctHit}%`]),
    el('span', {}, [` · точно ${t.exact} · близко ${t.close} · грань ${t.edge} · пропуск ${t.miss} · лишние ${t.extra}`]),
    el('br', {}),
    el('span', {}, [`Средний сдвиг ${fmt(t.meanDevMs)} мс (${t.meanDevMs > 0 ? 'тянете' : 'торопите'}), разброс ${fmt(t.sdDevMs)} мс`]),
    t.dynChecked ? el('span', {}, [` · динамика ${Math.round((t.dynOk / t.dynChecked) * 100)}%`]) : el('span', {}, ['']),
  ]);

  // ── Полосы отклонений по сегментам ──
  const bySeg = groupBySegment(results);
  const segBlocks = bySeg.map(({ lap, segIndex, items }) => {
    const strip = el('canvas', { class: 'seg-strip', width: 520, height: 54 }) as HTMLCanvasElement;
    queueMicrotask(() => drawStrip(strip, items));
    return el('div', { class: 'seg-detail' }, [
      el('div', { class: 'seg-detail-head muted' }, [`Круг ${lap + 1} · Сегмент ${segIndex + 1} — ниже=торопите (раньше), выше=тянете (позже)`]),
      strip,
    ]);
  });

  const legend = el('div', { class: 'legend muted' }, [
    swatch(COL.exact, 'точно'), swatch(COL.close, 'близко'), swatch(COL.edge, 'на грани'),
    swatch(COL.miss, 'пропуск'),
  ]);

  const overlay = el('div', { class: 'modal-overlay', onclick: (e) => { if (e.target === overlay) overlay.remove(); } }, [
    el('div', { class: 'modal' }, [
      el('div', { class: 'modal-head' }, [el('h3', {}, ['Отчёт по сессии']), el('button', { class: 'btn btn-x', onclick: () => overlay.remove() }, ['×'])]),
      summary,
      el('h4', {}, ['Распределение отклонений']), histo, legend,
      el('h4', {}, ['По сегментам']), table,
      el('h4', {}, ['Где поспешил / опоздал']), ...segBlocks,
      el('div', { class: 'tb-row' }, [el('button', { class: 'btn', onclick: () => onExport() }, ['Экспорт отчёта JSON'])]),
    ]),
  ]);
  document.body.append(overlay);
  drawHisto(histo, results);
}

interface SegGroup { lap: number; segIndex: number; items: Result[]; }
function groupBySegment(results: Result[]): SegGroup[] {
  const map = new Map<string, SegGroup>();
  for (const r of results) {
    if (!r.meta) continue; // лишние без привязки к ноте
    const k = `${r.meta.lap}:${r.meta.segIndex}`;
    let g = map.get(k);
    if (!g) { g = { lap: r.meta.lap, segIndex: r.meta.segIndex, items: [] }; map.set(k, g); }
    g.items.push(r);
  }
  const out = [...map.values()];
  out.sort((a, b) => a.lap - b.lap || a.segIndex - b.segIndex);
  for (const g of out) g.items.sort((a, b) => (a.meta!.barInSeg - b.meta!.barInSeg) || (a.meta!.noteTick - b.meta!.noteTick));
  return out;
}

function drawStrip(c: HTMLCanvasElement, items: Result[]): void {
  const ctx = c.getContext('2d'); if (!ctx) return;
  const w = c.width, h = c.height, mid = h / 2;
  const RANGE = 80; // ±мс до края
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = COL.mid; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
  const n = items.length || 1;
  const step = w / n;
  items.forEach((r, i) => {
    const x = i * step + step / 2;
    if (r.kind === 'miss') {
      ctx.fillStyle = COL.miss; ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('×', x, mid);
      return;
    }
    if (r.devSec === undefined) return;
    const devMs = r.devSec * MS;
    const clamped = Math.max(-RANGE, Math.min(RANGE, devMs));
    const yy = mid - (clamped / RANGE) * (mid - 6); // выше center = позже (late), ниже = раньше
    ctx.strokeStyle = r.klass === 'exact' ? COL.exact : r.klass === 'close' ? COL.close : COL.edge;
    ctx.lineWidth = Math.max(2, step * 0.5);
    ctx.beginPath(); ctx.moveTo(x, mid); ctx.lineTo(x, yy); ctx.stroke();
  });
}

function drawHisto(c: HTMLCanvasElement, results: Result[]): void {
  const ctx = c.getContext('2d'); if (!ctx) return;
  const devs = results.filter((r) => r.kind === 'hit' && r.devSec !== undefined).map((r) => (r.devSec as number) * MS);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#8296aa'; ctx.font = '11px system-ui'; ctx.textAlign = 'left';
  if (!devs.length) { ctx.fillText('нет данных', 10, 60); return; }
  const BINS = 41, RANGE = 120;
  const bins = new Array(BINS).fill(0);
  for (const d of devs) { const b = Math.min(BINS - 1, Math.max(0, Math.round(((d + RANGE) / (2 * RANGE)) * (BINS - 1)))); bins[b]++; }
  const max = Math.max(...bins);
  const bw = c.width / BINS;
  for (let i = 0; i < BINS; i++) {
    const hh = (bins[i] / max) * (c.height - 20);
    ctx.fillStyle = i === (BINS - 1) / 2 ? COL.exact : COL.close;
    ctx.fillRect(i * bw, c.height - 16 - hh, bw - 1, hh);
  }
  ctx.fillStyle = '#8296aa';
  ctx.fillText('−120 (раньше)', 2, c.height - 2); ctx.fillText('0', c.width / 2 - 4, c.height - 2);
  ctx.textAlign = 'right'; ctx.fillText('+120 (позже)', c.width - 2, c.height - 2); ctx.textAlign = 'left';
}

function td(text: string, cls = ''): HTMLTableCellElement { return el('td', cls ? { class: cls } : {}, [text]); }
function fmt(ms: number): string { return (ms >= 0 ? '+' : '') + ms.toFixed(1); }
function swatch(color: string, label: string): HTMLElement {
  return el('span', { class: 'sw' }, [el('i', { style: `background:${color}` }), label]);
}

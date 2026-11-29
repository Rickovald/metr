/** Модалка итогового отчёта: таблица по сегментам, итоги, гистограмма отклонений, экспорт. */
import { el } from './dom';
import type { Result } from '../core/matcher';
import type { buildReport } from '../core/report';

type Report = ReturnType<typeof buildReport>;
const MS = 1000;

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
    el('thead', {}, [el('tr', {}, ['Круг', 'Сегмент', 'Точно', 'Близко', 'Грань', 'Пропуск', 'Лишние', 'Сдвиг, мс', 'SD, мс', 'Динамика'].map((h) => el('th', {}, [h])))]),
    el('tbody', {}, rows),
  ]);

  const summary = el('div', { class: 'report-summary' }, [
    el('b', {}, [`Попадания: ${pctHit}%`]),
    el('span', {}, [` · точно ${t.exact} · близко ${t.close} · грань ${t.edge} · пропуск ${t.miss} · лишние ${t.extra}`]),
    el('br', {}),
    el('span', {}, [`Средний сдвиг ${fmt(t.meanDevMs)} мс (${t.meanDevMs > 0 ? 'тянете' : 'торопите'}), разброс ${fmt(t.sdDevMs)} мс`]),
    t.dynChecked ? el('span', {}, [` · динамика ${Math.round((t.dynOk / t.dynChecked) * 100)}%`]) : el('span', {}, ['']),
  ]);

  const overlay = el('div', { class: 'modal-overlay', onclick: (e) => { if (e.target === overlay) close(); } }, [
    el('div', { class: 'modal' }, [
      el('div', { class: 'modal-head' }, [el('h3', {}, ['Отчёт по сессии']), el('button', { class: 'btn btn-x', onclick: () => close() }, ['×'])]),
      summary, histo, table,
      el('div', { class: 'tb-row' }, [el('button', { class: 'btn', onclick: () => onExport() }, ['Экспорт отчёта JSON'])]),
    ]),
  ]);
  document.body.append(overlay);
  drawHisto(histo, results);

  function close(): void { overlay.remove(); }
}

function td(text: string, cls = ''): HTMLTableCellElement { return el('td', cls ? { class: cls } : {}, [text]); }
function fmt(ms: number): string { return (ms >= 0 ? '+' : '') + ms.toFixed(1); }

function drawHisto(c: HTMLCanvasElement, results: Result[]): void {
  const ctx = c.getContext('2d'); if (!ctx) return;
  const devs = results.filter((r) => r.kind === 'hit' && r.devSec !== undefined).map((r) => (r.devSec as number) * MS);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#8296aa'; ctx.font = '11px system-ui';
  if (!devs.length) { ctx.fillText('нет данных', 10, 60); return; }
  const BINS = 41, RANGE = 120; // ±120 мс
  const bins = new Array(BINS).fill(0);
  for (const d of devs) { const b = Math.min(BINS - 1, Math.max(0, Math.round(((d + RANGE) / (2 * RANGE)) * (BINS - 1)))); bins[b]++; }
  const max = Math.max(...bins);
  const bw = c.width / BINS;
  for (let i = 0; i < BINS; i++) {
    const h = (bins[i] / max) * (c.height - 20);
    ctx.fillStyle = i === (BINS - 1) / 2 ? '#2fae57' : '#ffc40c';
    ctx.fillRect(i * bw, c.height - 16 - h, bw - 1, h);
  }
  ctx.fillStyle = '#8296aa';
  ctx.fillText('−120мс', 2, c.height - 2); ctx.fillText('0', c.width / 2 - 4, c.height - 2); ctx.fillText('+120мс', c.width - 42, c.height - 2);
}

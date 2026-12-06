/**
 * Пост-сессионный разбор (ADR-11). Рисуется ТОЛЬКО после записанной сессии,
 * чтобы не мешать живому процессу. Показывает:
 *   • ритмическую сетку (как в DAW): такты/доли/дробление, по выбору 4..32 и
 *     триоль/пентоль/секстоль — чистый ориентир по темпу;
 *   • вейвформ громкости записи со входа;
 *   • ожидаемые ноты (цель) снизу и найденные онсеты сверху, по вердикту.
 * Онсеты можно добавить (клик по пустому) и убрать (клик по онсету) — но не
 * двигать; дорожку целиком выравнивают сдвигом. Вердикты пересчитываются на лету.
 */
import { el, clear } from './dom';
import { rematch, type ReviewMatch } from '../core/review-match';
import { buildReport } from '../core/report';
import type { Expected, Result } from '../core/matcher';

const MS = 1000;
const COL = {
  exact: '#2fae57', close: '#ffc40c', edge: '#ff9a3c', extra: '#b06cff', miss: '#ff5a3c',
  wave: '#31506e', waveEdge: '#5986b0', mid: '#223042',
  bar: '#5a6b84', beat: '#3c4a5e', sub: '#232c38', tup: '#3f5478', ruler: '#8296aa',
};
const RULER_H = 18;
const WAVE_H = 150;
const H = RULER_H + WAVE_H;
const HIT_PX = 6; // радиус попадания по онсету
const DRAG_PX = 4; // порог «это прокрутка, а не клик»
const MAX_PPS = 1600;
const ZOOM_WHEEL = 1.08; // мягкое колесо
const MIN_LINE_PX = 5; // не рисуем слой сетки, если линии ближе этого

export interface ReviewOnset { time: number; peakDb?: number; manual?: boolean }
export interface ReviewData {
  samples: Float32Array;
  sampleRate: number;
  startCtxTime: number; // ctx-время начала записи (sample 0)
  expected: Array<Omit<Expected, 'id'>>;
  onsets: ReviewOnset[];
  strictnessName: string;
  bpm: number;
  beatsPerBar?: number; // размер (числитель), для тактовых линий
  gridDiv?: number; // стартовое дробление: 4|8|16|32 (0 — выкл)
  gridTup?: number; // стартовая группировка: 1(ровно)|3|5|6
}
export interface ReviewOpts {
  onDownload(onsets: ReviewOnset[], nudgeSec: number, results: Result[]): void;
  onReport(results: Result[]): void;
}

export function showReviewModal(data: ReviewData, opts: ReviewOpts): void {
  const dur = Math.max(
    data.samples.length / data.sampleRate,
    lastTime(data.expected.map((e) => e.time - data.startCtxTime)),
    lastTime(data.onsets.map((o) => o.time - data.startCtxTime)),
  ) + 0.2;

  // ── Пик-конверт громкости (один раз) ──
  const bucketSec = 0.004;
  const nb = Math.max(1, Math.ceil(dur / bucketSec));
  const env = new Float32Array(nb);
  let peak = 1e-6;
  {
    const s = data.samples, sr = data.sampleRate;
    for (let i = 0; i < s.length; i++) {
      const a = Math.abs(s[i]!);
      const b = (i / sr / bucketSec) | 0;
      if (b < nb && a > env[b]!) env[b] = a;
    }
    for (let b = 0; b < nb; b++) if (env[b]! > peak) peak = env[b]!;
  }

  // ── Темп/сетка ──
  const beatSec = 60 / Math.max(1, data.bpm);
  const beatsPerBar = Math.max(1, data.beatsPerBar ?? 4);
  // Такт 1 — первый такт после всех отсчётов (обычного и гайдового). Самая ранняя
  // ожидаемая нота уже после count-in; отматываем к началу её такта по PPQ.
  const PPQ = 24;
  let anchorRel = 0;
  if (data.expected.length) {
    const first = data.expected.reduce((a, b) => (b.time < a.time ? b : a), data.expected[0]!);
    const offBeats = first.meta.barInSeg * beatsPerBar + first.meta.noteTick / PPQ;
    anchorRel = (first.time - data.startCtxTime) - offBeats * beatSec;
  }

  // ── Состояние ──
  const onsets: ReviewOnset[] = data.onsets.map((o) => ({ ...o }));
  let nudgeSec = 0;
  let gridDiv = data.gridDiv ?? 8;
  let gridTup = data.gridTup ?? 1;
  let canvasW = 900;
  let fitPps = canvasW / dur;
  let pps = fitPps;
  let scroll = 0;
  let last: ReviewMatch = { verdicts: [], missed: [], results: [] };

  const canvas = el('canvas', { class: 'review-canvas' }) as HTMLCanvasElement;
  const stats = el('div', { class: 'review-stats' });
  const nudgeVal = el('span', { class: 'review-nudge-val muted' }, ['0 мс']);
  const nudge = el('input', { type: 'range', min: '-200', max: '200', step: '1', value: '0', class: 'review-nudge' }) as HTMLInputElement;
  const divWrap = el('span', { class: 'seg' });
  const tupWrap = el('span', { class: 'seg' });

  const relToX = (rel: number): number => (rel - scroll) * pps;
  const xToRel = (x: number): number => scroll + x / pps;
  const viewSec = (): number => canvasW / pps;
  function clampScroll(): void { scroll = Math.min(Math.max(0, dur - viewSec()), Math.max(0, scroll)); }
  const crisp = (x: number): number => Math.round(x) + 0.5;

  function recompute(): void {
    last = rematch(data.expected, onsets.map((o) => o.time + nudgeSec));
    const t = buildReport(last.results).totals;
    clear(stats);
    stats.append(
      el('b', {}, [`Попадания: ${Math.round(t.hitRate * 100)}%`]),
      el('span', { class: 'muted' }, [` · точно ${t.exact} · близко ${t.close} · грань ${t.edge} · пропуск ${t.miss} · лишние ${t.extra} · нот ${t.notes}`]),
    );
    if (t.notes > 0) stats.append(el('span', { class: 'muted' }, [` · сдвиг ${fmt(t.meanDevMs)} мс (${t.meanDevMs > 0 ? 'тянете' : 'торопите'})`]));
    draw();
  }

  let raf = 0;
  function schedule(): void { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
  function draw(): void {
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.clearRect(0, 0, canvasW, H);
    drawGrid(ctx);
    drawWave(ctx);
    drawCountIn(ctx);
    drawExpected(ctx);
    drawOnsets(ctx);
    drawRuler(ctx);
  }

  function eachLine(stepSec: number, cb: (rel: number, k: number) => void): void {
    if (stepSec <= 0) return;
    const relL = scroll, relR = scroll + viewSec();
    let k = Math.ceil((relL - anchorRel) / stepSec);
    for (let rel = anchorRel + k * stepSec; rel <= relR; rel += stepSec, k++) {
      if (rel >= -0.001) cb(rel, k);
    }
  }
  function vline(ctx: CanvasRenderingContext2D, rel: number, color: string, w: number, dash: boolean): void {
    const x = crisp(relToX(rel));
    ctx.strokeStyle = color; ctx.lineWidth = w;
    if (dash) ctx.setLineDash([3, 3]); else ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x, RULER_H); ctx.lineTo(x, H); ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawGrid(ctx: CanvasRenderingContext2D): void {
    const a = anchorRel - 1e-4; // сетка только с первого такта (слева — отсчёт)
    if (gridDiv > 0) {
      const subStep = beatSec * 4 / gridDiv; // дробление
      if (subStep * pps >= MIN_LINE_PX && gridDiv > 4) eachLine(subStep, (rel) => { if (rel >= a) vline(ctx, rel, COL.sub, 1, false); });
      if (gridTup > 1) {
        const tupStep = beatSec / gridTup;
        if (tupStep * pps >= MIN_LINE_PX) eachLine(tupStep, (rel) => { if (rel >= a) vline(ctx, rel, COL.tup, 1, true); });
      }
      if (beatSec * pps >= MIN_LINE_PX) eachLine(beatSec, (rel) => { if (rel >= a) vline(ctx, rel, COL.beat, 1, false); });
    }
    eachLine(beatSec * beatsPerBar, (rel, k) => { if (rel >= a) vline(ctx, rel, COL.bar, k === 0 ? 2 : 1.5, false); });
  }

  function drawCountIn(ctx: CanvasRenderingContext2D): void {
    const x1 = relToX(Math.max(0, anchorRel));
    if (x1 <= 2) return; // такт 1 у левого края — отсчёта не видно
    ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fillRect(0, RULER_H, Math.min(canvasW, x1), H - RULER_H);
    if (x1 >= 44) { ctx.fillStyle = COL.ruler; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText('отсчёт', Math.min(x1 / 2, x1 - 4), RULER_H + 11); }
  }

  function envAt(relNoNudge: number, relNext: number): number {
    const b0 = Math.max(0, (relNoNudge / bucketSec) | 0);
    const b1 = Math.min(nb - 1, Math.max(b0, (relNext / bucketSec) | 0));
    let m = 0; for (let b = b0; b <= b1; b++) if (env[b]! > m) m = env[b]!;
    return m;
  }
  function drawWave(ctx: CanvasRenderingContext2D): void {
    const mid = RULER_H + WAVE_H / 2;
    const amp = WAVE_H / 2 - 12;
    ctx.strokeStyle = COL.mid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, crisp(mid) - 0.5); ctx.lineTo(canvasW, crisp(mid) - 0.5); ctx.stroke();
    ctx.fillStyle = COL.wave; ctx.strokeStyle = COL.waveEdge; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= canvasW; x++) {
      const a = (envAt(xToRel(x) - nudgeSec, xToRel(x + 1) - nudgeSec) / peak) * amp;
      ctx.lineTo(x, mid - a);
    }
    for (let x = canvasW; x >= 0; x--) {
      const a = (envAt(xToRel(x) - nudgeSec, xToRel(x + 1) - nudgeSec) / peak) * amp;
      ctx.lineTo(x, mid + a);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  function drawExpected(ctx: CanvasRenderingContext2D): void {
    ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    data.expected.forEach((e, i) => {
      const x = relToX(e.time - data.startCtxTime);
      if (x < -4 || x > canvasW + 4) return;
      if (last.missed[i] === true) {
        ctx.strokeStyle = COL.miss; ctx.lineWidth = 1.5; ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(crisp(x), RULER_H); ctx.lineTo(crisp(x), H); ctx.stroke();
        ctx.fillStyle = COL.miss; ctx.fillText('×', x, H - 2);
      } else {
        ctx.fillStyle = COL.exact; // ожидаемая нота — короткий тик снизу
        ctx.fillRect(crisp(x) - 0.5, H - 8, 1.5, 8);
      }
    });
  }

  function drawOnsets(ctx: CanvasRenderingContext2D): void {
    onsets.forEach((o, i) => {
      const x = relToX(o.time - data.startCtxTime + nudgeSec);
      if (x < -6 || x > canvasW + 6) return;
      const v = last.verdicts[i];
      const color = !v || v.kind === 'extra' ? COL.extra
        : v.klass === 'exact' ? COL.exact : v.klass === 'close' ? COL.close : COL.edge;
      ctx.strokeStyle = color; ctx.lineWidth = o.manual ? 2 : 1.5; ctx.globalAlpha = o.manual ? 1 : 0.92;
      ctx.beginPath(); ctx.moveTo(crisp(x), RULER_H + 6); ctx.lineTo(crisp(x), H - 8); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(x - 4, RULER_H); ctx.lineTo(x + 4, RULER_H); ctx.lineTo(x, RULER_H + 6); ctx.closePath(); ctx.fill();
      if (o.manual) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.75; ctx.stroke(); }
    });
  }

  function drawRuler(ctx: CanvasRenderingContext2D): void {
    ctx.clearRect(0, 0, canvasW, RULER_H);
    ctx.fillStyle = 'rgba(255,255,255,0.025)'; ctx.fillRect(0, 0, canvasW, RULER_H);
    ctx.fillStyle = COL.ruler; ctx.font = '10px system-ui'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const barStep = beatSec * beatsPerBar;
    if (barStep * pps >= 36) {
      eachLine(barStep, (rel, k) => { if (rel >= anchorRel - 1e-4 && k >= 0) ctx.fillText(`${k + 1}`, relToX(rel) + 3, RULER_H / 2); });
    } else {
      const step = niceStep(viewSec() / 8);
      const first = Math.ceil(scroll / step) * step;
      for (let t = first; t <= scroll + viewSec(); t += step) ctx.fillText(`${t.toFixed(step < 1 ? 1 : 0)}с`, relToX(t) + 2, RULER_H / 2);
    }
  }

  // ── Взаимодействие: тянуть = прокрутка; клик = добавить/убрать онсет ──
  function onsetAt(x: number): number {
    let best = -1, bestD = HIT_PX;
    onsets.forEach((o, i) => { const d = Math.abs(relToX(o.time - data.startCtxTime + nudgeSec) - x); if (d <= bestD) { bestD = d; best = i; } });
    return best;
  }
  let pan: { startX: number; startScroll: number; moved: boolean; marker: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect(); const x = e.clientX - r.left;
    canvas.setPointerCapture(e.pointerId);
    pan = { startX: x, startScroll: scroll, moved: false, marker: onsetAt(x) };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pan) return;
    const r = canvas.getBoundingClientRect(); const x = e.clientX - r.left;
    if (Math.abs(x - pan.startX) > DRAG_PX) pan.moved = true;
    if (pan.moved) { scroll = pan.startScroll - (x - pan.startX) / pps; clampScroll(); schedule(); }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (pan && !pan.moved) {
      if (pan.marker >= 0) onsets.splice(pan.marker, 1); // убрать
      else { const r = canvas.getBoundingClientRect(); onsets.push({ time: data.startCtxTime + xToRel(e.clientX - r.left) - nudgeSec, manual: true }); }
      recompute();
    }
    pan = null; canvas.releasePointerCapture(e.pointerId);
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect(); const cx = e.clientX - r.left;
    const relAt = xToRel(cx);
    pps = Math.min(MAX_PPS, Math.max(fitPps, pps * (e.deltaY < 0 ? ZOOM_WHEEL : 1 / ZOOM_WHEEL)));
    scroll = relAt - cx / pps; clampScroll(); draw();
  }, { passive: false });

  nudge.addEventListener('input', () => { nudgeSec = Number(nudge.value) / MS; nudgeVal.textContent = `${nudge.value} мс`; recompute(); });

  function seg(label: string, active: boolean, onClick: () => void): HTMLButtonElement {
    return el('button', { class: active ? 'seg-btn active' : 'seg-btn', onclick: onClick }, [label]);
  }
  function refreshGridCtl(): void {
    clear(divWrap);
    for (const d of [0, 4, 8, 16, 32]) divWrap.append(seg(d === 0 ? 'нет' : String(d), gridDiv === d, () => { gridDiv = d; refreshGridCtl(); draw(); }));
    clear(tupWrap);
    for (const [t, lbl] of [[1, 'ровно'], [3, '3'], [5, '5'], [6, '6']] as Array<[number, string]>) {
      tupWrap.append(seg(lbl, gridTup === t, () => { gridTup = t; refreshGridCtl(); draw(); }));
    }
  }
  refreshGridCtl();

  function zoom(f: number): void { const m = scroll + viewSec() / 2; pps = Math.min(MAX_PPS, Math.max(fitPps, pps * f)); scroll = m - viewSec() / 2; clampScroll(); draw(); }
  const zoomOut = el('button', { class: 'btn', onclick: () => zoom(1 / 1.5) }, ['−']);
  const zoomIn = el('button', { class: 'btn', onclick: () => zoom(1.5) }, ['+']);
  const fitBtn = el('button', { class: 'btn', onclick: () => { pps = fitPps; scroll = 0; draw(); } }, ['Вписать']);
  const resetBtn = el('button', { class: 'btn', onclick: () => { onsets.length = 0; for (const o of data.onsets) onsets.push({ ...o }); nudgeSec = 0; nudge.value = '0'; nudgeVal.textContent = '0 мс'; recompute(); } }, ['Сбросить правки']);

  const legend = el('div', { class: 'legend muted' }, [
    sw(COL.exact, 'точно'), sw(COL.close, 'близко'), sw(COL.edge, 'грань'), sw(COL.extra, 'лишний'), sw(COL.miss, 'пропуск'),
  ]);

  const overlay = el('div', { class: 'modal-overlay', onclick: (ev) => { if (ev.target === overlay) overlay.remove(); } }, [
    el('div', { class: 'modal modal-wide' }, [
      el('div', { class: 'modal-head' }, [el('h3', {}, ['Разбор записи']), el('button', { class: 'btn btn-x', onclick: () => overlay.remove() }, ['×'])]),
      stats,
      el('div', { class: 'tb-row review-controls' }, [
        el('label', {}, ['СЕТКА']), divWrap, el('label', {}, ['ГРУППА']), tupWrap,
      ]),
      el('div', { class: 'tb-row review-controls' }, [
        el('label', {}, ['МАСШТАБ']), zoomOut, zoomIn, fitBtn,
        el('label', {}, ['СДВИГ']), nudge, nudgeVal, resetBtn,
      ]),
      canvas,
      el('div', { class: 'review-help muted' }, ['Тянуть — прокрутка, колесо — масштаб. Клик по дорожке — добавить онсет, клик по онсету — убрать. «Сдвиг» выравнивает всю дорожку под задержку.']),
      legend,
      el('div', { class: 'tb-row' }, [
        el('button', { class: 'btn', onclick: () => opts.onReport(last.results) }, ['Текстовый отчёт']),
        el('button', { class: 'btn', onclick: () => opts.onDownload(onsets, nudgeSec, last.results) }, ['Скачать запись (WAV+JSON)']),
      ]),
    ]),
  ]);
  document.body.append(overlay);

  // размер canvas под фактическую ширину (чёткость: битмап = client × DPR)
  const dpr = window.devicePixelRatio || 1;
  canvasW = Math.max(320, Math.round(canvas.clientWidth || 900));
  fitPps = canvasW / dur; pps = fitPps;
  canvas.width = Math.round(canvasW * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.height = `${H}px`;
  canvas.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
  recompute();
}

function lastTime(arr: number[]): number { let m = 0; for (const x of arr) if (x > m) m = x; return m; }
function fmt(ms: number): string { return (ms >= 0 ? '+' : '') + ms.toFixed(1); }
function niceStep(target: number): number {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(1e-3, target))));
  for (const m of [1, 2, 5, 10]) if (pow * m >= target) return pow * m;
  return pow * 10;
}
function sw(color: string, label: string): HTMLElement { return el('span', { class: 'sw' }, [el('i', { style: `background:${color}` }), label]); }

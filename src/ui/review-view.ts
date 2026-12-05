/**
 * Пост-сессионный разбор (ADR-11). Рисуется ТОЛЬКО после записанной сессии,
 * чтобы не мешать живому процессу. Показывает:
 *   • вейвформ громкости записи со входа,
 *   • сетку ожидаемых нот (клик/цель),
 *   • найденные детектором онсеты, раскрашенные по вердикту.
 * Пользователь может: выровнять дорожку сдвигом (компенсация задержек),
 * добавить/убрать/подвинуть онсет (если автодетектор сбоил) — вердикты и
 * проценты пересчитываются на лету тем же автоматом, что и в движке.
 */
import { el, clear } from './dom';
import { rematch, type ReviewMatch } from '../core/review-match';
import { buildReport } from '../core/report';
import type { Expected, Result } from '../core/matcher';

const MS = 1000;
const COL = {
  exact: '#2fae57', close: '#ffc40c', edge: '#ff9a3c', miss: '#ff5a3c', extra: '#b06cff',
  wave: '#324b64', waveEdge: '#4a6a8c', grid: '#283140', gridDown: '#3d4a5c',
  ruler: '#8296aa', mid: '#2a3340',
};
const RULER_H = 20;
const WAVE_H = 150;
const H = RULER_H + WAVE_H;
const HIT_PX = 6; // радиус попадания по онсету
const DRAG_PX = 4; // порог «это перетаскивание, а не клик»
const MAX_PPS = 1200; // предел увеличения, px/с

export interface ReviewOnset { time: number; peakDb?: number; manual?: boolean }
export interface ReviewData {
  samples: Float32Array;
  sampleRate: number;
  startCtxTime: number; // ctx-время начала записи (sample 0)
  expected: Array<Omit<Expected, 'id'>>;
  onsets: ReviewOnset[];
  strictnessName: string;
  bpm: number;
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

  // ── Состояние вида ──
  const onsets: ReviewOnset[] = data.onsets.map((o) => ({ ...o }));
  let nudgeSec = 0;
  const canvasW = Math.max(520, Math.min(980, Math.floor(window.innerWidth * 0.86)));
  const fitPps = canvasW / dur;
  let pps = fitPps;
  let scroll = 0; // левый край, с
  let last: ReviewMatch = { verdicts: [], missed: [], results: [] };

  const canvas = el('canvas', { class: 'review-canvas' }) as HTMLCanvasElement;
  const stats = el('div', { class: 'review-stats' });
  const nudgeVal = el('span', { class: 'review-nudge-val muted' }, ['0 мс']);
  const nudge = el('input', { type: 'range', min: '-200', max: '200', step: '1', value: '0', class: 'review-nudge' }) as HTMLInputElement;

  // ── Координаты ──
  const relToX = (rel: number): number => (rel - scroll) * pps;
  const xToRel = (x: number): number => scroll + x / pps;
  const viewSec = (): number => canvasW / pps;
  function clampScroll(): void {
    const max = Math.max(0, dur - viewSec());
    scroll = Math.min(max, Math.max(0, scroll));
  }

  // ── Пересчёт вердиктов ──
  function recompute(): void {
    const times = onsets.map((o) => o.time + nudgeSec);
    last = rematch(data.expected, times);
    const t = buildReport(last.results).totals;
    const pct = Math.round(t.hitRate * 100);
    clear(stats);
    stats.append(
      el('b', {}, [`Попадания: ${pct}%`]),
      el('span', { class: 'muted' }, [
        ` · точно ${t.exact} · близко ${t.close} · грань ${t.edge} · пропуск ${t.miss} · лишние ${t.extra} · нот ${t.notes}`,
      ]),
    );
    if (t.notes > 0) {
      stats.append(el('span', { class: 'muted' }, [
        ` · сдвиг ${fmt(t.meanDevMs)} мс (${t.meanDevMs > 0 ? 'тянете' : 'торопите'})`,
      ]));
    }
    draw();
  }

  // ── Отрисовка ──
  let raf = 0;
  function schedule(): void { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
  function draw(): void {
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.clearRect(0, 0, canvasW, H);
    drawRuler(ctx);
    drawWave(ctx);
    drawGrid(ctx);
    drawOnsets(ctx);
  }

  function drawRuler(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(255,255,255,0.02)'; ctx.fillRect(0, 0, canvasW, RULER_H);
    const step = niceStep(viewSec() / 8);
    const first = Math.ceil(scroll / step) * step;
    ctx.fillStyle = COL.ruler; ctx.font = '10px system-ui'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = COL.mid; ctx.lineWidth = 1;
    for (let tS = first; tS <= scroll + viewSec(); tS += step) {
      const x = relToX(tS);
      ctx.beginPath(); ctx.moveTo(x, RULER_H - 5); ctx.lineTo(x, RULER_H); ctx.stroke();
      ctx.textAlign = 'left'; ctx.fillText(`${tS.toFixed(step < 1 ? 1 : 0)}с`, x + 2, RULER_H / 2);
    }
  }

  function drawWave(ctx: CanvasRenderingContext2D): void {
    const mid = RULER_H + WAVE_H / 2;
    const amp = WAVE_H / 2 - 6;
    ctx.strokeStyle = COL.mid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(canvasW, mid); ctx.stroke();
    ctx.strokeStyle = COL.waveEdge; ctx.fillStyle = COL.wave; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= canvasW; x++) {
      const r0 = xToRel(x) - nudgeSec; // громкость привязана к онсетам → двигается со сдвигом
      const r1 = xToRel(x + 1) - nudgeSec;
      const b0 = Math.max(0, (r0 / bucketSec) | 0);
      const b1 = Math.min(nb - 1, Math.max(b0, (r1 / bucketSec) | 0));
      let m = 0;
      for (let b = b0; b <= b1; b++) if (env[b]! > m) m = env[b]!;
      const a = (m / peak) * amp;
      ctx.lineTo(x, mid - a);
    }
    for (let x = canvasW; x >= 0; x--) {
      const r0 = xToRel(x) - nudgeSec, r1 = xToRel(x + 1) - nudgeSec;
      const b0 = Math.max(0, (r0 / bucketSec) | 0);
      const b1 = Math.min(nb - 1, Math.max(b0, (r1 / bucketSec) | 0));
      let m = 0;
      for (let b = b0; b <= b1; b++) if (env[b]! > m) m = env[b]!;
      const a = (m / peak) * amp;
      ctx.lineTo(x, mid + a);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawGrid(ctx: CanvasRenderingContext2D): void {
    ctx.font = '9px system-ui'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    data.expected.forEach((e, i) => {
      const rel = e.time - data.startCtxTime;
      const x = relToX(rel);
      if (x < -2 || x > canvasW + 2) return;
      const down = e.meta.noteTick === 0;
      const missed = last.missed[i] === true;
      ctx.strokeStyle = missed ? COL.miss : (down ? COL.gridDown : COL.grid);
      ctx.lineWidth = missed ? 1.5 : 1;
      if (!missed) { ctx.setLineDash(down ? [] : [3, 3]); } else ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x, RULER_H); ctx.lineTo(x, H); ctx.stroke();
      ctx.setLineDash([]);
      if (missed) { ctx.fillStyle = COL.miss; ctx.fillText('×', x, RULER_H + 8); }
    });
  }

  function drawOnsets(ctx: CanvasRenderingContext2D): void {
    onsets.forEach((o, i) => {
      const rel = o.time - data.startCtxTime + nudgeSec;
      const x = relToX(rel);
      if (x < -6 || x > canvasW + 6) return;
      const v = last.verdicts[i];
      const color = !v ? COL.extra
        : v.kind === 'extra' ? COL.extra
          : v.klass === 'exact' ? COL.exact : v.klass === 'close' ? COL.close : COL.edge;
      ctx.strokeStyle = color; ctx.lineWidth = o.manual ? 2 : 1.5;
      ctx.globalAlpha = o.manual ? 1 : 0.9;
      ctx.beginPath(); ctx.moveTo(x, RULER_H + 2); ctx.lineTo(x, H); ctx.stroke();
      ctx.globalAlpha = 1;
      // головка-треугольник
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - 4, RULER_H + 1); ctx.lineTo(x + 4, RULER_H + 1); ctx.lineTo(x, RULER_H + 7);
      ctx.closePath(); ctx.fill();
      if (o.manual) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.75; ctx.stroke(); }
    });
  }

  // ── Взаимодействие ──
  interface Drag { kind: 'pan' | 'onset'; idx: number; startX: number; moved: boolean; }
  let drag: Drag | null = null;

  function onsetAt(x: number): number {
    let best = -1, bestD = HIT_PX;
    onsets.forEach((o, i) => {
      const ox = relToX(o.time - data.startCtxTime + nudgeSec);
      const d = Math.abs(ox - x);
      if (d <= bestD) { bestD = d; best = i; }
    });
    return best;
  }

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const relAt = xToRel(cx);
    const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
    pps = Math.min(MAX_PPS, Math.max(fitPps, pps * factor));
    scroll = relAt - cx / pps;
    clampScroll(); draw();
  }, { passive: false });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    canvas.setPointerCapture(e.pointerId);
    if (y < RULER_H) { drag = { kind: 'pan', idx: -1, startX: x, moved: false }; return; }
    const hit = onsetAt(x);
    if (hit >= 0) { drag = { kind: 'onset', idx: hit, startX: x, moved: false }; return; }
    // пустое место → новый ручной онсет, сразу «в перетаскивании»
    const time = data.startCtxTime + xToRel(x) - nudgeSec;
    onsets.push({ time, manual: true });
    drag = { kind: 'onset', idx: onsets.length - 1, startX: x, moved: true };
    recompute();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (Math.abs(x - drag.startX) > DRAG_PX) drag.moved = true;
    if (drag.kind === 'pan') {
      scroll -= (x - drag.startX) / pps; drag.startX = x; clampScroll(); schedule();
    } else if (drag.moved) {
      const o = onsets[drag.idx]; if (!o) return;
      o.time = data.startCtxTime + xToRel(x) - nudgeSec; o.manual = true;
      recompute();
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (drag && drag.kind === 'onset' && !drag.moved) {
      onsets.splice(drag.idx, 1); // клик без движения — убрать онсет
      recompute();
    }
    drag = null;
    canvas.releasePointerCapture(e.pointerId);
  });

  nudge.addEventListener('input', () => {
    nudgeSec = Number(nudge.value) / MS;
    nudgeVal.textContent = `${nudge.value} мс`;
    recompute();
  });

  const zoomOut = el('button', { class: 'btn', onclick: () => { zoom(1 / 1.5); } }, ['−']);
  const zoomIn = el('button', { class: 'btn', onclick: () => { zoom(1.5); } }, ['+']);
  const fitBtn = el('button', { class: 'btn', onclick: () => { pps = fitPps; scroll = 0; draw(); } }, ['Вписать']);
  function zoom(f: number): void {
    const relMid = scroll + viewSec() / 2;
    pps = Math.min(MAX_PPS, Math.max(fitPps, pps * f));
    scroll = relMid - viewSec() / 2; clampScroll(); draw();
  }

  const resetBtn = el('button', { class: 'btn', onclick: () => {
    onsets.length = 0; for (const o of data.onsets) onsets.push({ ...o });
    nudgeSec = 0; nudge.value = '0'; nudgeVal.textContent = '0 мс'; recompute();
  } }, ['Сбросить правки']);

  const legend = el('div', { class: 'legend muted' }, [
    sw(COL.exact, 'точно'), sw(COL.close, 'близко'), sw(COL.edge, 'грань'),
    sw(COL.extra, 'лишний'), sw(COL.miss, 'пропуск'),
  ]);

  const overlay = el('div', { class: 'modal-overlay', onclick: (ev) => { if (ev.target === overlay) overlay.remove(); } }, [
    el('div', { class: 'modal modal-wide' }, [
      el('div', { class: 'modal-head' }, [
        el('h3', {}, ['Разбор записи']),
        el('button', { class: 'btn btn-x', onclick: () => overlay.remove() }, ['×']),
      ]),
      stats,
      el('div', { class: 'tb-row review-controls' }, [
        el('label', {}, ['МАСШТАБ']), zoomOut, zoomIn, fitBtn,
        el('label', {}, ['СДВИГ']), nudge, nudgeVal, resetBtn,
      ]),
      canvas,
      el('div', { class: 'review-help muted' }, [
        'Клик по дорожке — добавить онсет, клик по онсету — убрать, тянуть — подвинуть. Линейка сверху — прокрутка, колесо — масштаб, «Сдвиг» — выравнивание под задержку.',
      ]),
      legend,
      el('div', { class: 'tb-row' }, [
        el('button', { class: 'btn', onclick: () => opts.onReport(last.results) }, ['Текстовый отчёт']),
        el('button', { class: 'btn', onclick: () => opts.onDownload(onsets, nudgeSec, last.results) }, ['Скачать запись (WAV+JSON)']),
      ]),
    ]),
  ]);
  document.body.append(overlay);

  // размеры canvas с учётом DPR
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(canvasW * dpr); canvas.height = Math.floor(H * dpr);
  canvas.style.width = `${canvasW}px`; canvas.style.height = `${H}px`;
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
function sw(color: string, label: string): HTMLElement {
  return el('span', { class: 'sw' }, [el('i', { style: `background:${color}` }), label]);
}

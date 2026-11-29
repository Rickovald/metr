/**
 * Пиано-ролл на canvas (ADR-9). Строки — голоса, столбцы — ячейки текущей сетки.
 * Ноты вне текущей сетки рисуются узкими метками в точной позиции.
 * Статический слой (сетка+ноты) и overlay (плейхед) — раздельные canvas.
 */
import { UI, LEVEL } from '../config/constants';
import type { Pattern, Note } from '../core/pattern';
import { putNote, removeNote, findNote, setLevel } from '../core/pattern';
import {
  barTicks, beatTicks, stepsInBar, stepTicks, cellStartTick, tickToCell, gridKey,
} from '../core/time';

export interface RollView { pattern: Pattern; voices: number; labels: string[]; }

export interface RollCallbacks {
  onEdit(notes: Note[]): void;
  onLevelDefault(level: number): void;
  positionTick(): number | null; // null — не играет
  defaultLevel(): number;
}

interface DragState {
  voice: number; tick: number; startY: number; startLevel: number;
  moved: boolean; created: boolean;
}

export function createRoll(container: HTMLElement, cb: RollCallbacks) {
  const base = document.createElement('canvas');
  const overlay = document.createElement('canvas');
  base.className = 'roll-base';
  overlay.className = 'roll-overlay';
  const scroll = document.createElement('div');
  scroll.className = 'roll-scroll';
  const stack = document.createElement('div');
  stack.className = 'roll-stack';
  stack.append(base, overlay);
  scroll.append(stack);
  container.append(scroll);

  let view: RollView | null = null;
  let cellW: number = UI.CELL_MIN_W;
  let drag: DragState | null = null;
  let raf = 0;
  interface Mark { x: number; color: string; side: string; born: number; }
  let marks: Mark[] = [];
  const MARK_TTL = 1200;

  function layout(): { steps: number; width: number; height: number; colW: number } {
    const v = view!;
    const steps = stepsInBar(v.pattern.meter, v.pattern.grid);
    const avail = scroll.clientWidth - UI.ROLL_LABEL_W - UI.CELL_GAP;
    const fit = Math.floor(avail / steps) - UI.CELL_GAP;
    const colW = Math.max(UI.CELL_MIN_W, fit);
    const width = UI.ROLL_LABEL_W + steps * (colW + UI.CELL_GAP) + UI.CELL_GAP;
    const height = v.voices * (UI.CELL_H + UI.CELL_GAP) + UI.CELL_GAP;
    return { steps, width, height, colW };
  }

  function setupCanvas(c: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.floor(w * dpr); c.height = Math.floor(h * dpr);
    c.style.width = `${w}px`; c.style.height = `${h}px`;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  /** X координата начала тика (ячейка шириной = stepTicks соответствует colW). */
  function tickToX(tick: number): number {
    const v = view!;
    const step = stepTicks(v.pattern.grid);
    return UI.ROLL_LABEL_W + (tick / step) * (cellW + UI.CELL_GAP) + UI.CELL_GAP;
  }

  function redraw(): void {
    if (!view) return;
    const { steps, width, height, colW } = layout();
    cellW = colW;
    const ctx = setupCanvas(base, width, height);
    setupCanvas(overlay, width, height);
    ctx.clearRect(0, 0, width, height);

    const v = view;
    const bar = barTicks(v.pattern.meter);
    const bt = beatTicks(v.pattern.meter.den);

    // ячейки
    for (let row = 0; row < v.voices; row++) {
      const y = UI.CELL_GAP + row * (UI.CELL_H + UI.CELL_GAP);
      for (let i = 0; i < steps; i++) {
        const x = UI.ROLL_LABEL_W + UI.CELL_GAP + i * (colW + UI.CELL_GAP);
        const startTick = cellStartTick(i, v.pattern.grid);
        const isBeat = startTick % bt === 0;
        ctx.fillStyle = UI.CELL_EMPTY;
        roundRect(ctx, x, y, colW, UI.CELL_H, 6);
        ctx.fill();
        if (isBeat) {
          ctx.strokeStyle = UI.BEAT_LINE; ctx.lineWidth = 2;
          roundRect(ctx, x, y, colW, UI.CELL_H, 6); ctx.stroke();
        }
      }
      // подпись голоса
      ctx.fillStyle = '#9fb0c3';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(v.labels[row] ?? `#${row}`, 6, y + UI.CELL_H / 2);
    }

    // ноты
    for (const n of v.pattern.notes) {
      if (n.voice >= v.voices) continue;
      const row = n.voice;
      const y = UI.CELL_GAP + row * (UI.CELL_H + UI.CELL_GAP);
      const cell = tickToCell(n.tick, v.pattern.grid);
      ctx.fillStyle = UI.LEVEL_COLORS[n.level] ?? UI.LEVEL_COLORS[LEVEL.MAX]!;
      if (cell >= 0 && cell < steps) {
        const x = UI.ROLL_LABEL_W + UI.CELL_GAP + cell * (colW + UI.CELL_GAP);
        if (n.level === LEVEL.MIN) {
          drawDot(ctx, x + colW / 2, y + UI.CELL_H / 2);
        } else {
          const fillH = Math.max(6, (n.level / LEVEL.MAX) * UI.CELL_H);
          roundRect(ctx, x, y + (UI.CELL_H - fillH), colW, fillH, 6); ctx.fill();
        }
      } else if (n.tick < bar) {
        // off-grid: узкая метка в точной позиции
        const x = tickToX(n.tick);
        if (n.level === LEVEL.MIN) drawDot(ctx, x, y + UI.CELL_H / 2);
        else {
          const fillH = Math.max(6, (n.level / LEVEL.MAX) * UI.CELL_H);
          ctx.fillRect(x - UI.OFFGRID_W / 2, y + (UI.CELL_H - fillH), UI.OFFGRID_W, fillH);
        }
      }
    }
  }

  // ── Плейхед (overlay, rAF) ──
  function drawPlayhead(): void {
    const octx = overlay.getContext('2d')!;
    const w = overlay.clientWidth, h = overlay.clientHeight;
    octx.clearRect(0, 0, w, h);
    const nowMs = performance.now();
    marks = marks.filter((m) => nowMs - m.born < MARK_TTL);
    octx.font = '14px system-ui, sans-serif'; octx.textBaseline = 'middle';
    for (const m of marks) {
      const a = 1 - (nowMs - m.born) / MARK_TTL;
      octx.globalAlpha = Math.max(0, a);
      octx.fillStyle = m.color;
      octx.beginPath(); octx.arc(m.x, 12, 5, 0, Math.PI * 2); octx.fill();
      if (m.side) octx.fillText(m.side === 'early' ? '‹' : '›', m.x + (m.side === 'early' ? -14 : 8), 12);
      octx.globalAlpha = 1;
    }
    const pos = cb.positionTick();
    if (pos !== null && view) {
      const x = tickToX(pos);
      octx.strokeStyle = UI.PLAYHEAD_COLOR; octx.lineWidth = 2;
      octx.beginPath(); octx.moveTo(x, 0); octx.lineTo(x, h); octx.stroke();
    }
    raf = requestAnimationFrame(drawPlayhead);
  }
  function startPlayhead(): void { if (!raf) raf = requestAnimationFrame(drawPlayhead); }
  function stopPlayhead(): void {
    if (raf) cancelAnimationFrame(raf); raf = 0;
    const octx = overlay.getContext('2d')!;
    octx.clearRect(0, 0, overlay.clientWidth, overlay.clientHeight);
  }

  // ── Взаимодействие ──
  function hitTest(px: number, py: number): { voice: number; tick: number; existing: Note | undefined } | null {
    if (!view) return null;
    const v = view;
    const rowH = UI.CELL_H + UI.CELL_GAP;
    const row = Math.floor((py - UI.CELL_GAP) / rowH);
    if (row < 0 || row >= v.voices) return null;
    // 1) попадание по off-grid метке этого голоса
    for (const n of v.pattern.notes) {
      if (n.voice !== row) continue;
      if (tickToCell(n.tick, v.pattern.grid) >= 0) continue;
      if (Math.abs(tickToX(n.tick) - px) <= UI.HIT_RADIUS) {
        return { voice: row, tick: n.tick, existing: n };
      }
    }
    // 2) ячейка сетки
    const steps = stepsInBar(v.pattern.meter, v.pattern.grid);
    const i = Math.floor((px - UI.ROLL_LABEL_W - UI.CELL_GAP) / (cellW + UI.CELL_GAP));
    if (i < 0 || i >= steps) return null;
    const tick = cellStartTick(i, v.pattern.grid);
    return { voice: row, tick, existing: findNote(v.pattern.notes, row, tick) };
  }

  function onPointerDown(ev: PointerEvent): void {
    if (!view) return;
    const rect = base.getBoundingClientRect();
    const hit = hitTest(ev.clientX - rect.left, ev.clientY - rect.top);
    if (!hit) return;
    base.setPointerCapture(ev.pointerId);
    const v = view;
    if (hit.existing) {
      drag = { voice: hit.voice, tick: hit.tick, startY: ev.clientY, startLevel: hit.existing.level, moved: false, created: false };
    } else {
      const level = cb.defaultLevel();
      cb.onEdit(putNote(v.pattern.notes, { tick: hit.tick, voice: hit.voice, level, grid: gridKey(v.pattern.grid) }));
      drag = { voice: hit.voice, tick: hit.tick, startY: ev.clientY, startLevel: level, moved: false, created: true };
      redraw();
    }
  }

  function onPointerMove(ev: PointerEvent): void {
    if (!drag || !view) return;
    const dy = drag.startY - ev.clientY;
    if (Math.abs(dy) >= UI.DRAG_THRESHOLD_PX) drag.moved = true;
    const delta = Math.round(dy / UI.DRAG_PX_PER_LEVEL);
    const level = Math.min(LEVEL.MAX, Math.max(LEVEL.MIN, drag.startLevel + delta));
    const cur = findNote(view.pattern.notes, drag.voice, drag.tick);
    if (cur && cur.level !== level) {
      cb.onEdit(setLevel(view.pattern.notes, drag.voice, drag.tick, level));
      cb.onLevelDefault(level);
      redraw();
    }
  }

  function onPointerUp(_ev: PointerEvent): void {
    if (!drag || !view) { drag = null; return; }
    if (!drag.moved && !drag.created) {
      // чистый клик по существующей ноте → снять
      cb.onEdit(removeNote(view.pattern.notes, drag.voice, drag.tick));
      redraw();
    } else {
      const cur = findNote(view.pattern.notes, drag.voice, drag.tick);
      if (cur) cb.onLevelDefault(cur.level);
    }
    drag = null;
  }

  base.addEventListener('pointerdown', onPointerDown);
  base.addEventListener('pointermove', onPointerMove);
  base.addEventListener('pointerup', onPointerUp);
  window.addEventListener('resize', () => redraw());

  function addMark(tickInBar: number, color: string, side: string): void {
    if (!view) return;
    marks.push({ x: tickToX(tickInBar), color, side, born: performance.now() });
  }
  function clearMarks(): void { marks = []; }

  return {
    update(v: RollView): void { view = v; redraw(); },
    redraw,
    startPlayhead,
    stopPlayhead,
    addMark,
    clearMarks,
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawDot(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = UI.LEVEL_COLORS[0]!;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
}

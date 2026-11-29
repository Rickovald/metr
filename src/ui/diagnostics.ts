/** Панель диагностики тайминга: живая статистика probe + стресс-тест (планировщик — самописный). */
import { el } from './dom';
import type { ProbeStats } from '../audio/transport';

export interface DiagHost {
  probeStats(): ProbeStats;
  resetProbe(): void;
}

const REFRESH_MS = 250;
const STRESS_BURN_MS = 12;
const STRESS_EVERY_MS = 30;

export function createDiagnostics(container: HTMLElement, host: DiagHost) {
  const stats = el('div', { class: 'diag-stats muted' }, ['—']);
  const resetBtn = el('button', { class: 'btn', onclick: () => host.resetProbe() }, ['Сброс']);

  let stressTimer = 0;
  const stressBtn = el('button', { class: 'btn', onclick: () => toggleStress() }, ['Стресс-тест: выкл']);

  const details = el('details', { class: 'diag' }, [
    el('summary', {}, ['Диагностика тайминга клика']),
    el('div', { class: 'tb-row' }, [resetBtn, stressBtn]),
    stats,
  ]);
  container.append(details);

  function toggleStress(): void {
    if (stressTimer) {
      clearInterval(stressTimer); stressTimer = 0;
      stressBtn.textContent = 'Стресс-тест: выкл'; stressBtn.classList.remove('active');
    } else {
      stressTimer = window.setInterval(() => {
        const end = performance.now() + STRESS_BURN_MS;
        let x = 0; while (performance.now() < end) x += Math.random(); void x;
      }, STRESS_EVERY_MS);
      stressBtn.textContent = 'Стресс-тест: вкл'; stressBtn.classList.add('active');
    }
  }

  function fmt(n: number): string { return n.toFixed(1); }
  function tick(): void {
    if (!details.open) return; // не считать статистику, пока панель свёрнута
    const s = host.probeStats();
    stats.textContent =
      `событий: ${s.fired} · опоздало: ${s.late} · запас min: ${fmt(s.minLeadMs)} мс · ` +
      `p1: ${fmt(s.p1LeadMs)} мс · макс. ошибка интервала: ${fmt(s.maxIntervalErrMs)} мс`;
    stats.classList.toggle('bad', s.late > 0);
  }

  setInterval(tick, REFRESH_MS);
  return { refresh(): void { /* нет переключателей */ } };
}

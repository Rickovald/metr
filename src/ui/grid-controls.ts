/** Переиспользуемый блок выбора сетки: длительность + тип + размер + «N шагов». */
import { el, clear } from './dom';
import { GRID, GRID_DURATIONS, type GridDuration } from '../config/constants';
import { stepsInBar, type Meter, type Denominator, type Grid } from '../core/time';

export interface GridControlsHost {
  meter(): Meter;
  grid(): Grid;
  setMeter(num: number, den: Denominator): void;
  setGrid(duration: GridDuration, triplet: boolean): void;
}

export function createGridControls(host: GridControlsHost) {
  const numInput = el('input', {
    type: 'number', class: 'meter-num', min: GRID.METER_NUM_MIN, max: GRID.METER_NUM_MAX,
    onchange: (e) => {
      const n = Math.min(GRID.METER_NUM_MAX, Math.max(GRID.METER_NUM_MIN, Math.round(Number((e.target as HTMLInputElement).value))));
      host.setMeter(n, host.meter().den);
    },
  });
  const denWrap = el('span', { class: 'seg' });
  const durWrap = el('span', { class: 'seg' });
  const typeWrap = el('span', { class: 'seg' });
  const stepsLabel = el('span', { class: 'muted steps-label' }, ['—']);

  const element = el('div', { class: 'tb-row' }, [
    el('span', { class: 'tb-group' }, [el('label', {}, ['РАЗМЕР']), numInput, el('span', { class: 'slash' }, ['/']), denWrap]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['ДЛИТ.']), durWrap]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['ТИП']), typeWrap]),
    stepsLabel,
  ]);

  function seg(label: string, active: boolean, onClick: () => void): HTMLButtonElement {
    return el('button', { class: active ? 'seg-btn active' : 'seg-btn', onclick: onClick }, [label]);
  }

  function refresh(): void {
    const m = host.meter(); const g = host.grid();
    numInput.value = String(m.num);
    clear(denWrap);
    for (const d of GRID.DENOMINATORS) denWrap.append(seg(String(d), m.den === d, () => host.setMeter(m.num, d as Denominator)));
    clear(durWrap);
    for (const d of GRID_DURATIONS) durWrap.append(seg(d, g.duration === d, () => host.setGrid(d, g.triplet)));
    clear(typeWrap);
    typeWrap.append(seg('ровно', !g.triplet, () => host.setGrid(g.duration, false)));
    typeWrap.append(seg('триоль', g.triplet, () => host.setGrid(g.duration, true)));
    stepsLabel.textContent = `${stepsInBar(m, g)} шагов`;
  }

  return { element, refresh };
}

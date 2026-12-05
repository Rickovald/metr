/** Тулбар: транспорт, BPM+Tap, размер, сетка (длительность+тип), сэмпл, мастер, расстановки. */
import { el, clear } from './dom';
import { TIMING, GRID, GRID_DURATIONS, type GridDuration } from '../config/constants';
import type { Pattern } from '../core/pattern';
import { stepsInBar, type Denominator } from '../core/time';

export interface ToolbarHost {
  getPattern(): Pattern;
  isPlaying(): boolean;
  togglePlay(): void;
  setBpm(bpm: number): void;
  setMeter(num: number, den: Denominator): void;
  setGrid(duration: GridDuration, triplet: boolean): void;
  setMaster(frac: number): void;
  placeBeats(): void;
  placeGrid(): void;
  clearNotes(): void;
  loadSample(): void;
  clearSample(): void;
  hasSample(): boolean;
  clickSound(): boolean;
  setClickSound(on: boolean): void;
}

const PCT = 100;

export function createToolbar(container: HTMLElement, host: ToolbarHost) {
  const taps: number[] = [];

  const playBtn = el('button', { class: 'btn btn-primary', onclick: () => host.togglePlay() }, ['▶ Играть']);

  const bpmRange = el('input', {
    type: 'range', class: 'bpm-range',
    min: TIMING.BPM_MIN, max: TIMING.BPM_MAX, step: TIMING.BPM_STEP,
    oninput: (e) => host.setBpm(Number((e.target as HTMLInputElement).value)),
  });
  const bpmNum = el('input', {
    type: 'number', class: 'bpm-num',
    min: TIMING.BPM_MIN, max: TIMING.BPM_MAX, step: '0.1',
    onchange: (e) => host.setBpm(Number((e.target as HTMLInputElement).value)),
  });
  const tapBtn = el('button', { class: 'btn', onclick: () => doTap() }, ['Tap']);

  const numInput = el('input', {
    type: 'number', class: 'meter-num', min: GRID.METER_NUM_MIN, max: GRID.METER_NUM_MAX,
    onchange: (e) => {
      const n = Math.round(Number((e.target as HTMLInputElement).value));
      host.setMeter(clampNum(n), host.getPattern().meter.den);
    },
  });
  const denWrap = el('span', { class: 'seg' });

  const durWrap = el('span', { class: 'seg' });
  const typeWrap = el('span', { class: 'seg' });
  const clickWrap = el('span', { class: 'seg' });
  const stepsLabel = el('span', { class: 'muted steps-label' }, ['— шагов']);

  const sampleBtn = el('button', { class: 'btn', onclick: () => host.loadSample() }, ['Файл сэмпла…']);
  const sampleClear = el('button', { class: 'btn btn-x', title: 'Убрать сэмпл', onclick: () => host.clearSample() }, ['×']);

  const masterRange = el('input', {
    type: 'range', class: 'master-range', min: 0, max: PCT, step: 1,
    oninput: (e) => host.setMaster(Number((e.target as HTMLInputElement).value) / PCT),
  });

  const row1 = el('div', { class: 'tb-row' }, [
    playBtn,
    el('span', { class: 'tb-group' }, [el('label', {}, ['ТЕМП']), bpmRange, bpmNum, tapBtn]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['РАЗМЕР']), numInput, el('span', { class: 'slash' }, ['/']), denWrap]),
  ]);
  const row2 = el('div', { class: 'tb-row' }, [
    el('span', { class: 'tb-group' }, [el('label', {}, ['ДЛИТЕЛЬНОСТЬ']), durWrap]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['ТИП']), typeWrap]),
    stepsLabel,
    el('span', { class: 'tb-group' }, [el('label', {}, ['СЭМПЛ']), sampleBtn, sampleClear]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['КЛИК']), clickWrap]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['МАСТЕР']), masterRange]),
  ]);
  const row3 = el('div', { class: 'tb-row' }, [
    el('label', {}, ['РАССТАНОВКА']),
    el('button', { class: 'btn', onclick: () => host.placeBeats() }, ['Доли']),
    el('button', { class: 'btn', onclick: () => host.placeGrid() }, ['Сетка']),
    el('button', { class: 'btn', onclick: () => host.clearNotes() }, ['Очистить']),
  ]);
  container.append(row1, row2, row3);

  function doTap(): void {
    const now = performance.now();
    taps.push(now);
    while (taps.length && now - taps[0]! > TIMING.TAP_WINDOW_MS) taps.shift();
    if (taps.length >= TIMING.TAP_MIN_TAPS) {
      let sum = 0;
      for (let i = 1; i < taps.length; i++) sum += taps[i]! - taps[i - 1]!;
      const avg = sum / (taps.length - 1);
      const MS_PER_MIN = 60000;
      const bpm = Math.round((MS_PER_MIN / avg) * 10) / 10;
      host.setBpm(bpm);
    }
  }

  function clampNum(n: number): number {
    return Math.min(GRID.METER_NUM_MAX, Math.max(GRID.METER_NUM_MIN, n));
  }

  function segButton(label: string, active: boolean, onClick: () => void): HTMLButtonElement {
    return el('button', { class: active ? 'seg-btn active' : 'seg-btn', onclick: onClick }, [label]);
  }

  function refresh(): void {
    const p = host.getPattern();
    playBtn.textContent = host.isPlaying() ? '■ Стоп' : '▶ Играть';
    playBtn.className = host.isPlaying() ? 'btn btn-primary playing' : 'btn btn-primary';
    bpmRange.value = String(p.bpm);
    if (document.activeElement !== bpmNum) bpmNum.value = String(p.bpm);
    numInput.value = String(p.meter.num);

    clear(denWrap);
    for (const d of GRID.DENOMINATORS) {
      denWrap.append(segButton(String(d), p.meter.den === d, () => host.setMeter(p.meter.num, d as Denominator)));
    }
    clear(durWrap);
    for (const d of GRID_DURATIONS) {
      durWrap.append(segButton(d, p.grid.duration === d, () => host.setGrid(d, p.grid.triplet)));
    }
    clear(typeWrap);
    typeWrap.append(segButton('ровно', !p.grid.triplet, () => host.setGrid(p.grid.duration, false)));
    typeWrap.append(segButton('триоль', p.grid.triplet, () => host.setGrid(p.grid.duration, true)));

    stepsLabel.textContent = `${stepsInBar(p.meter, p.grid)} шагов`;
    masterRange.value = String(Math.round(p.master * PCT));
    sampleBtn.textContent = host.hasSample() ? '✓ сэмпл загружен' : 'Файл сэмпла…';
    sampleClear.style.display = host.hasSample() ? '' : 'none';
    clear(clickWrap);
    const clickOn = host.clickSound();
    clickWrap.append(segButton('Бип', !clickOn, () => host.setClickSound(false)));
    clickWrap.append(segButton('Клик', clickOn, () => host.setClickSound(true)));
  }

  return { refresh };
}

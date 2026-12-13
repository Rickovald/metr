/** Панель цепочки: сегменты, круги, count-in, темп-план, библиотека, статус. */
import { el, clear } from './dom';
import { CHAIN, TIMING } from '../config/constants';
import type { Chain, TempoPlan } from '../core/chain';
import { createTagBar } from './tag-ui';
import type { TagDef } from '../core/tags';

export interface ChainHost {
  chain(): Chain;
  targetList(): Array<{ id: string; name: string }>;
  addSegment(): void;
  removeSegment(i: number): void;
  moveSegment(i: number, dir: -1 | 1): void;
  setSegmentTarget(i: number, targetId: string): void;
  setSegmentBars(i: number, bars: number): void;
  setLaps(n: number): void;
  setCountIn(on: boolean, bars: number): void;
  setSegCountIn(on: boolean, bars: number): void;
  setTempo(plan: TempoPlan | null): void;
  renameChain(name: string): void;
  chainList(): Array<{ id: string; name: string }>;
  currentChainId(): string;
  selectChain(id: string): void;
  newChain(): void;
  duplicateChain(): void;
  deleteChain(id: string): void;
  exportChain(): void;
  importChain(): void;
  restoreDefaults(): void;
  allTags(): TagDef[];
  chainTags(): string[];
  toggleChainTag(id: string): void;
  createChainTag(color: string, label: string): void;
  deleteTag(id: string): void;
  chainFilter(): string | null;
  setChainFilter(id: string | null): void;
  activeTargetId(): string;
  focusTarget(id: string): void;
}

export function createChainPanel(container: HTMLElement, host: ChainHost) {
  const selector = el('select', { class: 'diag-select', onchange: (e) => host.selectChain((e.target as HTMLSelectElement).value) }) as HTMLSelectElement;
  const nameInput = el('input', { type: 'text', class: 'preset-name', placeholder: 'имя цепочки', onchange: (e) => host.renameChain((e.target as HTMLInputElement).value) });

  const head = el('div', { class: 'tb-row' }, [
    el('label', {}, ['ЦЕПОЧКА']), selector, nameInput,
    el('button', { class: 'btn', onclick: () => host.newChain() }, ['+ новая']),
    el('button', { class: 'btn', title: 'Дублировать цепочку', onclick: () => host.duplicateChain() }, ['дубль']),
    el('button', { class: 'btn btn-x', title: 'Удалить цепочку', onclick: () => host.deleteChain(host.currentChainId()) }, ['×']),
    el('button', { class: 'btn', onclick: () => host.exportChain() }, ['Экспорт']),
    el('button', { class: 'btn', onclick: () => host.importChain() }, ['Импорт']),
    el('button', { class: 'btn', title: 'Вернуть встроенные цепочки и цели (ваши собственные не затронутся)', onclick: () => { if (confirm('Восстановить встроенные цепочки и цели?\nВаши собственные пресеты не затронутся; изменённые дефолтные вернутся к исходным.')) host.restoreDefaults(); } }, ['↺ дефолты']),
  ]);

  const segList = el('div', { class: 'seg-list' });
  const addBtn = el('button', { class: 'btn', onclick: () => host.addSegment() }, ['+ сегмент']);

  // круги + count-in
  const lapsInput = el('input', { type: 'number', class: 'meter-num', min: 0, title: '0 = без остановки', onchange: (e) => host.setLaps(Math.max(0, Math.floor(Number((e.target as HTMLInputElement).value)))) });
  const ciChk = el('input', { type: 'checkbox', onchange: () => host.setCountIn(ciChk.checked, Number(ciBars.value)) }) as HTMLInputElement;
  const ciBars = el('input', { type: 'number', class: 'meter-num', min: CHAIN.COUNTIN_MIN, max: CHAIN.COUNTIN_MAX, onchange: () => host.setCountIn(ciChk.checked, Number(ciBars.value)) }) as HTMLInputElement;
  const sciChk = el('input', { type: 'checkbox', onchange: () => host.setSegCountIn(sciChk.checked, Number(sciBars.value)) }) as HTMLInputElement;
  const sciBars = el('input', { type: 'number', class: 'meter-num', min: CHAIN.COUNTIN_MIN, max: CHAIN.COUNTIN_MAX, onchange: () => host.setSegCountIn(sciChk.checked, Number(sciBars.value)) }) as HTMLInputElement;

  const settings = el('div', { class: 'tb-row' }, [
    el('span', { class: 'tb-group' }, [el('label', {}, ['КРУГОВ (0=∞)']), lapsInput]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['COUNT-IN В НАЧАЛЕ']), ciChk, ciBars, el('span', { class: 'muted' }, ['тактов'])]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['COUNT-IN К СЕГМЕНТУ']), sciChk, sciBars, el('span', { class: 'muted' }, ['тактов · с превью цели'])]),
  ]);

  // темп-план
  const tChk = el('input', { type: 'checkbox', onchange: () => applyTempo() }) as HTMLInputElement;
  const tStart = numCell(TIMING.BPM_MIN, TIMING.BPM_MAX, applyTempo);
  const tEvery = numCell(1, 999, applyTempo);
  const tDelta = numCell(-100, 100, applyTempo);
  const tMax = numCell(TIMING.BPM_MIN, TIMING.BPM_MAX, applyTempo);
  const tempoRow = el('div', { class: 'tb-row' }, [
    el('span', { class: 'tb-group' }, [el('label', {}, ['АВТО-ТЕМП']), tChk]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['СТАРТ']), tStart]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['КАЖДЫЕ']), tEvery, el('span', { class: 'muted' }, ['кругов'])]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['Δ BPM']), tDelta]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['ПРЕДЕЛ']), tMax]),
  ]);

  const status = el('div', { class: 'chain-status muted' }, ['—']);

  const tagBar = createTagBar({
    allTags: () => host.allTags(), itemTags: () => host.chainTags(), toggleTag: (id) => host.toggleChainTag(id),
    createTag: (c, l) => host.createChainTag(c, l), deleteTag: (id) => host.deleteTag(id),
    filter: () => host.chainFilter(), setFilter: (id) => host.setChainFilter(id),
  });

  container.append(head, tagBar.element, segList, el('div', { class: 'tb-row' }, [addBtn]), settings, tempoRow, status);

  function numCell(min: number, max: number, on: () => void): HTMLInputElement {
    return el('input', { type: 'number', class: 'meter-num', min, max, onchange: on }) as HTMLInputElement;
  }

  function applyTempo(): void {
    if (!tChk.checked) { host.setTempo(null); return; }
    host.setTempo({
      start: Number(tStart.value), everyLaps: Math.max(1, Number(tEvery.value)),
      delta: Number(tDelta.value), max: Number(tMax.value),
    });
  }

  function segRow(i: number, segTargetId: string, bars: number): HTMLElement {
    const sel = el('select', { class: 'diag-select', onchange: (e) => host.setSegmentTarget(i, (e.target as HTMLSelectElement).value) }) as HTMLSelectElement;
    for (const t of host.targetList()) {
      const opt = el('option', { value: t.id }, [t.name || '(без имени)']);
      if (t.id === segTargetId) opt.setAttribute('selected', '');
      sel.append(opt);
    }
    sel.value = segTargetId;
    const barsInput = el('input', { type: 'number', class: 'meter-num', min: 1, value: String(bars), onchange: (e) => host.setSegmentBars(i, Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value)))) });
    const active = segTargetId === host.activeTargetId();
    return el('div', {
      class: active ? 'seg-row active' : 'seg-row',
      title: 'Клик по строке — показать цель на сетке',
      onclick: (e) => { if ((e.target as HTMLElement).closest('select, input, button')) return; host.focusTarget(segTargetId); },
    }, [
      el('span', { class: 'seg-idx' }, [String(i + 1)]),
      sel,
      barsInput, el('span', { class: 'muted' }, ['тактов']),
      el('button', { class: 'btn btn-x', title: 'Выше', onclick: () => host.moveSegment(i, -1) }, ['↑']),
      el('button', { class: 'btn btn-x', title: 'Ниже', onclick: () => host.moveSegment(i, 1) }, ['↓']),
      el('button', { class: 'btn btn-x', title: 'Удалить', onclick: () => host.removeSegment(i) }, ['×']),
    ]);
  }

  function refresh(): void {
    const c = host.chain();
    tagBar.refresh();
    if (document.activeElement !== nameInput) nameInput.value = c.name;
    clear(selector);
    const clist = host.chainList();
    if (!clist.some((x) => x.id === c.id)) clist.unshift({ id: c.id, name: c.name });
    for (const x of clist) {
      const opt = el('option', { value: x.id }, [x.name || '(без имени)']);
      if (x.id === c.id) opt.setAttribute('selected', '');
      selector.append(opt);
    }
    selector.value = c.id;

    clear(segList);
    if (c.segments.length === 0) segList.append(el('div', { class: 'muted' }, ['Нет сегментов. Добавьте сегмент и выберите цель.']));
    c.segments.forEach((s, i) => segList.append(segRow(i, s.target, s.bars)));

    lapsInput.value = String(c.laps);
    ciChk.checked = c.countIn.on;
    ciBars.value = String(c.countIn.bars);
    sciChk.checked = c.segCountIn.on;
    sciBars.value = String(c.segCountIn.bars);

    tChk.checked = c.tempo !== null;
    const t = c.tempo;
    tStart.value = String(t?.start ?? TIMING.BPM_DEFAULT);
    tEvery.value = String(t?.everyLaps ?? CHAIN.TEMPO_EVERY_LAPS_DEFAULT);
    tDelta.value = String(t?.delta ?? CHAIN.TEMPO_DELTA_DEFAULT);
    tMax.value = String(t?.max ?? TIMING.BPM_MAX);
  }

  function setStatus(text: string | null): void { status.textContent = text ?? '—'; }

  return { refresh, setStatus };
}

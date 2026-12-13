/** Редактор цели: имя, выбор/создание/удаление, своя сетка, guide, ролл одной дорожки. */
import { el, clear } from './dom';
import { CHAIN, GUIDE, type GridDuration } from '../config/constants';
import type { Note } from '../core/pattern';
import type { Target } from '../core/io';
import type { Denominator } from '../core/time';
import { createRoll } from './roll';
import { createGridControls } from './grid-controls';
import { createTagBar } from './tag-ui';
import { createSelect } from './controls';
import type { TagDef } from '../core/tags';

const PCT = 100;

export interface TargetEditorHost {
  currentTarget(): Target;
  targetList(): Target[];
  selectTarget(id: string): void;
  newTarget(): void;
  renameTarget(name: string): void;
  deleteTarget(id: string): void;
  setTargetMeter(num: number, den: Denominator): void;
  setTargetGrid(duration: GridDuration, triplet: boolean): void;
  exportTarget(): void;
  importTarget(): void;
  restoreDefaults(): void;
  onTargetEdit(notes: Note[]): void;
  targetDefaultLevel(): number;
  setTargetDefaultLevel(level: number): void;
  targetPositionTick(): number | null;
  guideOn(): boolean;
  guideVol(): number;
  setGuide(on: boolean, vol: number): void;
  guideMode(): 'all' | 'countin';
  setGuideMode(m: 'all' | 'countin'): void;
  previewTarget(): void;
  isPreviewing(): boolean;
  allTags(): TagDef[];
  targetTags(): string[];
  toggleTargetTag(id: string): void;
  createTargetTag(color: string, label: string): void;
  deleteTag(id: string): void;
  targetFilter(): string | null;
  setTargetFilter(id: string | null): void;
}

export function createTargetEditor(container: HTMLElement, host: TargetEditorHost) {
  const selector = createSelect({ className: 'target-select', title: 'Выбор цели', onChange: (v) => host.selectTarget(v) });
  const nameInput = el('input', { type: 'text', class: 'preset-name', placeholder: 'имя цели', onchange: (e) => host.renameTarget((e.target as HTMLInputElement).value) });

  const guideChk = el('input', { type: 'checkbox', onchange: (e) => host.setGuide((e.target as HTMLInputElement).checked, host.guideVol()) }) as HTMLInputElement;
  const guideVol = el('input', { type: 'range', class: 'master-range', min: 0, max: PCT, step: 1, oninput: (e) => host.setGuide(host.guideOn(), Number((e.target as HTMLInputElement).value) / PCT) });
  const guideModeWrap = el('span', { class: 'seg' });

  const previewBtn = el('button', { class: 'btn btn-play', title: 'Прослушать цель (клик + гайд, один такт по кругу)', onclick: () => host.previewTarget() }, ['▶ Прослушать']) as HTMLButtonElement;
  const head = el('div', { class: 'tb-row' }, [
    el('label', {}, ['ЦЕЛЬ']), selector.element, nameInput, previewBtn,
    el('button', { class: 'btn', onclick: () => host.newTarget() }, ['+ новая']),
    el('button', { class: 'btn btn-x', title: 'Удалить цель', onclick: () => host.deleteTarget(host.currentTarget().id) }, ['×']),
    el('button', { class: 'btn', onclick: () => host.exportTarget() }, ['Экспорт']),
    el('button', { class: 'btn', onclick: () => host.importTarget() }, ['Импорт']),
    el('button', { class: 'btn', title: 'Вернуть встроенные цели (ваши не затронутся)', onclick: () => { if (confirm('Восстановить встроенные цели?\nВаши собственные не затронутся; изменённые встроенные вернутся к исходным.')) host.restoreDefaults(); } }, ['↺ цели']),
    el('span', { class: 'tb-group' }, [el('label', {}, ['GUIDE']), guideChk, guideVol, guideModeWrap]),
  ]);

  const gc = createGridControls({
    meter: () => host.currentTarget().pattern.meter,
    grid: () => host.currentTarget().pattern.grid,
    setMeter: host.setTargetMeter,
    setGrid: host.setTargetGrid,
  });

  const tagBar = createTagBar({
    allTags: () => host.allTags(), itemTags: () => host.targetTags(), toggleTag: (id) => host.toggleTargetTag(id),
    createTag: (c, l) => host.createTargetTag(c, l), deleteTag: (id) => host.deleteTag(id),
    filter: () => host.targetFilter(), setFilter: (id) => host.setTargetFilter(id),
  });
  const rollHost = el('div', { class: 'roll-host' });
  container.append(head, tagBar.element, gc.element, rollHost);

  const roll = createRoll(rollHost, {
    onEdit: host.onTargetEdit,
    onLevelDefault: host.setTargetDefaultLevel,
    defaultLevel: host.targetDefaultLevel,
    positionTick: host.targetPositionTick,
  });

  function refresh(): void {
    const t = host.currentTarget();
    const tlist = host.targetList();
    if (!tlist.some((x) => x.id === t.id)) tlist.unshift(t);
    selector.set(tlist.map((x) => ({ value: x.id, label: x.name || '(без имени)' })), t.id);
    if (document.activeElement !== nameInput) nameInput.value = t.name;
    guideChk.checked = host.guideOn();
    guideVol.value = String(Math.round(host.guideVol() * PCT));
    clear(guideModeWrap);
    const gm = host.guideMode();
    guideModeWrap.append(
      el('button', { class: gm === 'countin' ? 'seg-btn active' : 'seg-btn', onclick: () => host.setGuideMode('countin') }, ['только count-in']),
      el('button', { class: gm === 'all' ? 'seg-btn active' : 'seg-btn', onclick: () => host.setGuideMode('all') }, ['всегда']),
    );
    previewBtn.textContent = host.isPreviewing() ? '■ Стоп' : '▶ Прослушать';
    tagBar.refresh();
    gc.refresh();
    roll.update({ pattern: t.pattern, voices: 1, labels: ['Удар'] });
  }

  return {
    refresh,
    redrawRoll: () => roll.update({ pattern: host.currentTarget().pattern, voices: 1, labels: ['Удар'] }),
    startPlayhead: () => roll.startPlayhead(),
    stopPlayhead: () => roll.stopPlayhead(),
    addMark: (tick: number, color: string, side: string) => roll.addMark(tick, color, side),
    clearMarks: () => roll.clearMarks(),
  };
}

export const TARGET_LEVEL_DEFAULT = CHAIN.TARGET_LEVEL_DEFAULT;
export const GUIDE_VOL_DEFAULT = GUIDE.VOL_DEFAULT;

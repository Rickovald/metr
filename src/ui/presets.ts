/** Панель пресетов клика: сохранение, список, загрузка, удаление, экспорт/импорт JSON. */
import { el, clear } from './dom';
import type { Preset } from '../core/io';

export interface PresetHost {
  presets(): Preset[];
  savePreset(name: string): void;
  loadPreset(name: string): void;
  deletePreset(name: string): void;
  exportCurrent(): void;
  importFile(): void;
}

export function createPresets(container: HTMLElement, host: PresetHost) {
  const nameInput = el('input', { type: 'text', class: 'preset-name', placeholder: 'имя пресета' });
  const list = el('div', { class: 'preset-list' });

  const row = el('div', { class: 'tb-row' }, [
    el('label', {}, ['ПРЕСЕТЫ']),
    nameInput,
    el('button', { class: 'btn', onclick: () => { const n = nameInput.value.trim(); if (n) { host.savePreset(n); nameInput.value = ''; } } }, ['Сохранить']),
    el('button', { class: 'btn', onclick: () => host.exportCurrent() }, ['Экспорт JSON']),
    el('button', { class: 'btn', onclick: () => host.importFile() }, ['Импорт JSON']),
  ]);
  container.append(row, list);

  function refresh(): void {
    clear(list);
    for (const p of host.presets()) {
      const chip = el('span', { class: 'chip' }, [
        el('button', { class: 'chip-name', onclick: () => host.loadPreset(p.name) }, [p.name]),
        el('button', { class: 'chip-x', title: 'Удалить', onclick: () => host.deletePreset(p.name) }, ['×']),
      ]);
      list.append(chip);
    }
  }

  return { refresh };
}

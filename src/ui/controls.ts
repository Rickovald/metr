/**
 * Единый кастомный дропдаун (ui-select) в общем стиле приложения.
 * Главное отличие от нативного <select>: НЕ закрывается при скролле страницы;
 * закрывается только по клику вне, Escape или выбору. Свой скролл-лист с
 * overscroll-behavior: contain — не «подхватывает» прокрутку страницы.
 */
import { el, clear } from './dom';

export interface SelectOption { value: string; label: string; }

export interface UiSelect {
  element: HTMLElement;
  set(options: SelectOption[], value: string): void;
  value(): string;
  setValue(value: string): void;
}

// Один открытый список на всё приложение; закрытие — общими слушателями (без утечки на каждый экземпляр).
let closeOpen: (() => void) | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('click', () => { if (closeOpen) closeOpen(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && closeOpen) closeOpen(); });
}

export function createSelect(cfg: { className?: string; title?: string; onChange: (value: string) => void }): UiSelect {
  const cur = el('span', { class: 'ui-select-cur' }, ['']);
  const btn = el('button', { class: 'ui-select-btn', type: 'button', title: cfg.title ?? '' }, [cur, el('i', { class: 'ui-select-caret' })]) as HTMLButtonElement;
  const pop = el('div', { class: 'ui-select-pop' });
  pop.style.display = 'none';
  const wrap = el('span', { class: 'ui-select' + (cfg.className ? ' ' + cfg.className : '') }, [btn, pop]);

  let options: SelectOption[] = [];
  let value = '';
  let open = false;

  function labelOf(v: string): string { const o = options.find((x) => x.value === v); return o ? o.label : ''; }
  function renderCur(): void { cur.textContent = labelOf(value) || '—'; }

  function buildPop(): void {
    clear(pop);
    for (const o of options) {
      pop.append(el('div', { class: o.value === value ? 'ui-opt sel' : 'ui-opt', onclick: () => pick(o.value) }, [o.label || '(без имени)']));
    }
  }

  function close(): void {
    if (!open) return;
    open = false; pop.style.display = 'none'; wrap.classList.remove('open');
    if (closeOpen === close) closeOpen = null;
  }
  function openUp(): void {
    if (open) return;
    if (closeOpen && closeOpen !== close) closeOpen();
    open = true; pop.style.display = ''; wrap.classList.add('open');
    buildPop(); closeOpen = close;
    const sel = pop.querySelector('.ui-opt.sel') as HTMLElement | null;
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }
  function pick(v: string): void {
    const changed = v !== value;
    value = v; renderCur(); close();
    if (changed) cfg.onChange(v);
  }

  btn.addEventListener('click', (e) => { e.stopPropagation(); if (open) close(); else openUp(); });
  pop.addEventListener('click', (e) => e.stopPropagation());

  return {
    element: wrap,
    set(next, v) { options = next; value = v; renderCur(); if (open) buildPop(); },
    value: () => value,
    setValue(v) { value = v; renderCur(); if (open) buildPop(); },
  };
}

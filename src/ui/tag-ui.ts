/** Полоска тегов (а-ля Guitar Rig): фильтр-чипы + теги текущего элемента + меню «+ тег». */
import { el, clear } from './dom';
import { TAG_PALETTE, type TagDef } from '../core/tags';

export interface TagBarHost {
  allTags(): TagDef[];
  itemTags(): string[];
  toggleTag(id: string): void;
  createTag(color: string, label: string): void; // создать тег и повесить на текущий элемент
  deleteTag(id: string): void; // удалить из реестра и со всех элементов
  filter(): string | null;
  setFilter(id: string | null): void;
}

function dot(color: string): HTMLElement { return el('i', { class: 'tag-dot', style: `background:${color}` }); }

export function createTagBar(host: TagBarHost): { element: HTMLElement; refresh: () => void } {
  const filterWrap = el('span', { class: 'tag-filter' });
  const itemWrap = el('span', { class: 'tag-item' });
  const addBtn = el('button', { class: 'btn tag-add', title: 'Теги элемента' }, ['🏷']);
  const menu = el('div', { class: 'tag-menu' }); menu.style.display = 'none';
  const element = el('div', { class: 'tb-row tag-bar' }, [filterWrap, itemWrap, el('span', { class: 'tag-addwrap' }, [addBtn, menu])]);

  let open = false;
  function setOpen(v: boolean): void { open = v; menu.style.display = v ? '' : 'none'; if (v) buildMenu(); }
  addBtn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(!open); });
  menu.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', (e) => { if (open && !element.contains(e.target as Node)) setOpen(false); });

  let pickColor: string = TAG_PALETTE[0]!;
  function buildMenu(): void {
    clear(menu);
    const sel = new Set(host.itemTags());
    for (const t of host.allTags()) {
      const on = sel.has(t.id);
      const row = el('div', { class: on ? 'tag-menu-row on' : 'tag-menu-row', onclick: () => { host.toggleTag(t.id); refresh(); buildMenu(); } }, [
        dot(t.color), el('span', { class: 'tag-menu-lbl' }, [t.label || '(без подписи)']), el('span', { class: 'tag-check' }, [on ? '✓' : '']),
        el('button', { class: 'btn btn-x tag-del', title: 'Удалить тег из реестра', onclick: (e) => { e.stopPropagation(); host.deleteTag(t.id); refresh(); buildMenu(); } }, ['×']),
      ]);
      menu.append(row);
    }
    const swatches = el('span', { class: 'tag-swatches' });
    TAG_PALETTE.forEach((c, i) => {
      const sw = el('button', { class: i === 0 ? 'tag-sw sel' : 'tag-sw', style: `background:${c}`, title: c, onclick: () => { pickColor = c; for (const n of Array.from(swatches.children)) n.classList.remove('sel'); sw.classList.add('sel'); } });
      swatches.append(sw);
    });
    pickColor = TAG_PALETTE[0]!;
    const labelInput = el('input', { type: 'text', class: 'tag-label-input', placeholder: 'подпись (необязательно)' }) as HTMLInputElement;
    const addRow = el('div', { class: 'tag-menu-new' }, [
      swatches, labelInput,
      el('button', { class: 'btn', onclick: () => { host.createTag(pickColor, labelInput.value.trim()); labelInput.value = ''; refresh(); buildMenu(); } }, ['+ тег']),
    ]);
    menu.append(el('div', { class: 'tag-menu-sep muted' }, ['Новый тег']), addRow);
  }

  function refresh(): void {
    const defs = host.allTags();
    const f = host.filter();
    clear(filterWrap);
    filterWrap.append(el('button', { class: f === null ? 'tag-chip active' : 'tag-chip', onclick: () => host.setFilter(null) }, ['все']));
    for (const t of defs) {
      filterWrap.append(el('button', { class: f === t.id ? 'tag-chip active' : 'tag-chip', title: t.label || '', onclick: () => host.setFilter(f === t.id ? null : t.id) },
        t.label ? [dot(t.color), el('span', {}, [t.label])] : [dot(t.color)]));
    }
    clear(itemWrap);
    const byId = new Map(defs.map((t) => [t.id, t]));
    const ids = host.itemTags();
    if (ids.length) itemWrap.append(el('span', { class: 'muted tag-lbl' }, ['на элементе:']));
    for (const id of ids) {
      const t = byId.get(id); if (!t) continue;
      itemWrap.append(el('span', { class: 'tag-pill', title: 'Убрать с элемента', onclick: () => { host.toggleTag(id); refresh(); } },
        t.label ? [dot(t.color), el('span', {}, [t.label]), el('span', { class: 'tag-pill-x' }, ['×'])] : [dot(t.color), el('span', { class: 'tag-pill-x' }, ['×'])]));
    }
  }

  refresh();
  return { element, refresh };
}

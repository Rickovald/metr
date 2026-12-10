/**
 * Теги для целей и цепочек (а-ля Guitar Rig): кружок с цветом + опциональная подпись.
 * Реестр тегов хранится глобально (metr.tagdefs), на целях/цепочках — только id тегов.
 * Всё обратно совместимо: поля tags опциональны, старые данные грузятся без тегов.
 */
export interface TagDef { id: string; color: string; label?: string }

/** Пара готовых тегов из коробки. */
export const DEFAULT_TAGS: readonly TagDef[] = [
  { id: 'tag-warmup', color: '#2fae57', label: 'разминка' },
  { id: 'tag-technique', color: '#2d6cdf', label: 'техника' },
  { id: 'tag-speed', color: '#ff5a3c', label: 'скорость' },
  { id: 'tag-coord', color: '#ffc40c', label: 'координация' },
];

/** Палитра для новых тегов. */
export const TAG_PALETTE: readonly string[] = [
  '#2fae57', '#2d6cdf', '#ff5a3c', '#ffc40c', '#b06cff', '#2bb8c4', '#ff8a3c', '#8296aa',
];

function isObj(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null; }

export function parseTagDefs(raw: unknown): TagDef[] {
  if (!Array.isArray(raw)) return DEFAULT_TAGS.map((t) => ({ ...t }));
  const out: TagDef[] = [];
  for (const r of raw) {
    if (!isObj(r)) continue;
    const { id, color, label } = r;
    if (typeof id === 'string' && id && typeof color === 'string' && color) {
      out.push(typeof label === 'string' && label ? { id, color, label } : { id, color });
    }
  }
  return out.length ? out : DEFAULT_TAGS.map((t) => ({ ...t }));
}

/** Разбор списка id тегов на элементе (цель/цепочка). Невалидное → []. */
export function parseTagIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is string => typeof x === 'string' && !!x);
}

let tagCounter = 0;
export function makeTagId(): string { tagCounter += 1; return `tag-${Date.now().toString(36)}-${tagCounter.toString(36)}`; }

import { describe, it, expect } from 'vitest';
import { buildDefaults, DEFAULT_CHAIN_FILES } from './defaults';
import { DEFAULT_TAGS } from './tags';

describe('встроенные дефолты', () => {
  const { chains, targets, click } = buildDefaults();
  const tagIds = new Set(DEFAULT_TAGS.map((t) => t.id));
  const targetIds = new Set(targets.map((t) => t.id));

  it('4 цепочки и 26 уникальных целей', () => {
    expect(DEFAULT_CHAIN_FILES.length).toBe(4);
    expect(chains.length).toBe(4);
    expect(targets.length).toBe(26);
    expect(targetIds.size).toBe(26);
  });

  it('стартовый клик засеян (80 bpm)', () => {
    expect(click).not.toBeNull();
    expect(click!.bpm).toBe(80);
  });

  it('все сегменты ссылаются на существующие цели', () => {
    for (const c of chains) for (const s of c.segments) {
      expect(targetIds.has(s.target)).toBe(true);
    }
  });

  it('теги цепочек и целей — только из реестра DEFAULT_TAGS', () => {
    for (const c of chains) for (const id of c.tags) expect(tagIds.has(id)).toBe(true);
    for (const t of targets) for (const id of t.tags) expect(tagIds.has(id)).toBe(true);
  });

  it('у каждой цепочки и цели есть хотя бы один тег', () => {
    for (const c of chains) expect(c.tags.length).toBeGreaterThan(0);
    for (const t of targets) expect(t.tags.length).toBeGreaterThan(0);
  });

  it('нейминг стандартизирован: нет pm/open/closed и голого "16:"', () => {
    for (const t of targets) {
      expect(t.name).not.toMatch(/\b(pm|open|closed)\b/i);
      expect(t.name).not.toContain('16:');
    }
  });

  it('имя каждой цели начинается с сетки (4-е / 8-е / 16-е)', () => {
    for (const t of targets) expect(t.name).toMatch(/^(4-е|8-е|16-е)(:| |$)/);
  });

  it('общая «8-е: синкопа» — одна цель на две цепочки', () => {
    const syn = targets.filter((t) => t.id === 't-mx7iq6g8-3');
    expect(syn.length).toBe(1);
    expect(syn[0]!.name).toBe('8-е: синкопа');
  });

  it('у каждой цели ноты только на дорожке voice 0', () => {
    for (const t of targets) for (const n of t.pattern.notes) expect(n.voice).toBe(0);
  });
});

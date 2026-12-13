import { describe, it, expect } from 'vitest';
import { buildDefaults, DEFAULT_CHAIN_FILES, applyDefaultMeta, restoreDefaultsInto } from './defaults';
import { DEFAULT_TAGS } from './tags';
import { defaultChain, type Chain } from './chain';
import { defaultPattern } from './pattern';
import type { Target } from './io';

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


describe('applyDefaultMeta — миграция на существующие данные', () => {
  const mkTarget = (id: string, name: string, tags: string[]): Target => ({ id, name, pattern: defaultPattern(), tags });
  const mkChain = (id: string, name: string, tags: string[]): Chain => { const c = defaultChain(id); c.name = name; c.tags = tags; return c; };

  it('проставляет имя и теги по id, объединяя пользовательские теги', () => {
    const targets = [
      mkTarget('t-mx7ip61k-1', '16 open', []),
      mkTarget('t-mx35498t-1', 'Четверти closed', ['tag-custom']),
      mkTarget('t-other', 'Моё', ['x']),
    ];
    const chains = [mkChain('c-mxp1y0-1', 'старое имя', [])];
    expect(applyDefaultMeta(chains, targets)).toBe(true);

    const t1 = targets.find((t) => t.id === 't-mx7ip61k-1')!;
    expect(t1.name).toBe('16-е');
    expect(t1.tags).toContain('tag-warmup');
    expect(t1.tags).toContain('tag-technique');

    const t2 = targets.find((t) => t.id === 't-mx35498t-1')!;
    expect(t2.name).toBe('4-е');
    expect(t2.tags).toContain('tag-custom'); // пользовательский тег сохранён
    expect(t2.tags).toContain('tag-warmup');

    const t3 = targets.find((t) => t.id === 't-other')!;
    expect(t3.name).toBe('Моё');            // чужую цель не трогаем
    expect(t3.tags).toEqual(['x']);

    expect(chains[0]!.name).toBe('16-е с пропусками');
    expect(chains[0]!.tags).toEqual(['tag-technique', 'tag-coord']);
  });

  it('нет совпадений по id → false, данные не тронуты', () => {
    const targets = [mkTarget('t-zzz', 'X', [])];
    const chains = [mkChain('c-zzz', 'Y', [])];
    expect(applyDefaultMeta(chains, targets)).toBe(false);
    expect(targets[0]!.name).toBe('X');
    expect(chains[0]!.name).toBe('Y');
  });
});


describe('restoreDefaultsInto — восстановление дефолтов', () => {
  const mkT = (id: string, name: string, tags: string[]): Target => ({ id, name, pattern: defaultPattern(), tags });
  const mkC = (id: string, name: string, tags: string[]): Chain => { const c = defaultChain(id); c.name = name; c.tags = tags; return c; };

  it('добавляет недостающие, сбрасывает существующие дефолтные, не трогает чужое', () => {
    const chains = [mkC('c-custom', 'Моя', ['x']), mkC('c-mxp1y0-1', 'испорчено', [])];
    const targets = [mkT('t-custom', 'Моя цель', ['x']), mkT('t-mxp1y01-1', 'испорчено', [])];

    const n = restoreDefaultsInto(chains, targets);
    expect(n.chains).toBe(3);   // из 4 дефолтных одна уже была
    expect(n.targets).toBe(25); // из 26 дефолтных одна уже была

    expect(chains.find((c) => c.id === 'c-custom')!.name).toBe('Моя');       // чужое не тронуто
    expect(targets.find((t) => t.id === 't-custom')!.name).toBe('Моя цель');
    expect(chains.find((c) => c.id === 'c-mxp1y0-1')!.name).toBe('16-е с пропусками'); // дефолт сброшен
    expect(targets.find((t) => t.id === 't-mxp1y01-1')!.name).toBe('16-е: Р · И т');
    expect(chains.length).toBe(1 + 4);
    expect(targets.length).toBe(1 + 26);
  });
});

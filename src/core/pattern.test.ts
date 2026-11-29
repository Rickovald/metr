import { describe, it, expect } from 'vitest';
import {
  toggleCell, putNote, setLevel, findNote, autoVoice, placeBeats, placeGrid,
  clampNotesToBar, type Note,
} from './pattern';
import type { Meter, Grid } from './time';

const g = (duration: Grid['duration'], triplet = false): Grid => ({ duration, triplet });
const M44: Meter = { num: 4, den: 4 };

describe('toggleCell', () => {
  it('ставит и снимает ноту на ячейке', () => {
    let notes: Note[] = [];
    notes = toggleCell(notes, 1, 2, g('1/8'), 5); // ячейка 2 ×1/8 → tick 24
    expect(findNote(notes, 1, 24)).toMatchObject({ level: 5, grid: '1/8' });
    notes = toggleCell(notes, 1, 2, g('1/8'), 5);
    expect(findNote(notes, 1, 24)).toBeUndefined();
  });
});

describe('смена сетки не двигает ноты', () => {
  it('нота с ×1/8 остаётся на своём тике при переключении на ×1/8T', () => {
    let notes = putNote([], { tick: 12, voice: 2, level: 4, grid: '1/8' });
    // переключились на триоли и поставили ноту на tick 8
    notes = toggleCell(notes, 2, 1, g('1/8', true), 4); // ячейка 1 ×1/8T → tick 8
    const ticks = notes.map((n) => n.tick).sort((a, b) => a - b);
    expect(ticks).toEqual([8, 12]); // обе ноты сосуществуют (ровная + триольная)
  });
});

describe('setLevel', () => {
  it('меняет уровень конкретной ноты', () => {
    let notes = putNote([], { tick: 0, voice: 0, level: 5, grid: '1/4' });
    notes = setLevel(notes, 0, 0, 2);
    expect(findNote(notes, 0, 0)!.level).toBe(2);
  });
});

describe('autoVoice по секциям (4/4)', () => {
  it('сильная доля → 0, четверть → 1, восьмая → 2, 16-я → 3, 32-я → 4', () => {
    expect(autoVoice(0, M44, g('1/16'))).toBe(0); // даунбит
    expect(autoVoice(48, M44, g('1/16'))).toBe(0); // половина
    expect(autoVoice(24, M44, g('1/16'))).toBe(1); // четверть (не половина)
    expect(autoVoice(12, M44, g('1/16'))).toBe(2); // восьмая
    expect(autoVoice(6, M44, g('1/16'))).toBe(3); // шестнадцатая
    expect(autoVoice(3, M44, g('1/16'))).toBe(4); // 32-я
  });
  it('триольная позиция → по длительности сетки', () => {
    expect(autoVoice(8, M44, g('1/8', true))).toBe(2); // tick 8 не кратен 3 → по 1/8 → 2
  });
});

describe('расстановки', () => {
  it('«Доли»: 4 ноты на долях, уровень 5', () => {
    const notes = placeBeats(M44, g('1/4'));
    expect(notes.map((n) => n.tick)).toEqual([0, 24, 48, 72]);
    expect(notes.every((n) => n.level === 5)).toBe(true);
  });
  it('«Сетка» ×1/8: 8 нот, уровень 3', () => {
    const notes = placeGrid(M44, g('1/8'));
    expect(notes).toHaveLength(8);
    expect(notes.every((n) => n.level === 3)).toBe(true);
  });
});

describe('clampNotesToBar', () => {
  it('отсекает ноты за тактом', () => {
    const notes = putNote(putNote([], { tick: 72, voice: 0, level: 5, grid: '1/4' }),
      { tick: 96, voice: 0, level: 5, grid: '1/4' });
    expect(clampNotesToBar(notes, M44).map((n) => n.tick)).toEqual([72]);
  });
});

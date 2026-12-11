import { describe, it, expect } from 'vitest';
import { computeOffsetFromBeats } from './calibration';

const beats = [0, 0.5, 1, 1.5, 2, 2.5, 3]; // доли 120 BPM

describe('computeOffsetFromBeats', () => {
  it('удары на 30мс позже долей (outLat=0) → смещение −30мс', () => {
    const onsets = [0, 0.5, 1, 1.5, 2].map((b) => b + 0.03);
    const c = computeOffsetFromBeats(onsets, beats, 0);
    expect(c.offsetSec).toBeCloseTo(-0.03, 3);
    expect(c.n).toBe(5);
  });
  it('учитывает outputLatency: попадание в слышимую долю → смещение ~0', () => {
    const onsets = [0, 0.5, 1, 1.5].map((b) => b + 0.02);
    const c = computeOffsetFromBeats(onsets, beats, 0.02);
    expect(c.offsetSec).toBeCloseTo(0, 3);
  });
  it('фаза долей не привязана к нулю часов (нет modulo-бага)', () => {
    const phase = 7.123;
    const b = beats.map((x) => x + phase);
    const onsets = b.slice(0, 5).map((x) => x + 0.025);
    const c = computeOffsetFromBeats(onsets, b, 0);
    expect(c.offsetSec).toBeCloseTo(-0.025, 3);
  });
  it('отбрасывает выброс', () => {
    const onsets = [0.02, 0.52, 1.02, 1.7, 2.02]; // 1.7 — мимо
    const c = computeOffsetFromBeats(onsets, beats, 0);
    expect(c.offsetSec).toBeCloseTo(-0.02, 2);
  });
  it('мало данных → 0', () => {
    expect(computeOffsetFromBeats([0.1], beats, 0).offsetSec).toBe(0);
  });
});

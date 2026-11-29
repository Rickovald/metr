import { describe, it, expect } from 'vitest';
import { computeOffset } from './calibration';

describe('computeOffset', () => {
  it('стабильная задержка +30мс → смещение −30мс', () => {
    const P = 0.5; // доля 120 BPM
    const taps = [0, 1, 2, 3, 4].map((k) => k * P + 0.03); // всегда на 30мс позже
    const c = computeOffset(taps, P);
    expect(c.offsetSec).toBeCloseTo(-0.03, 3);
    expect(c.n).toBe(5);
  });
  it('отбрасывает выброс', () => {
    const P = 0.5;
    const taps = [0.02, 0.52, 1.02, 1.5 + 0.2, 2.02]; // один сильно мимо
    const c = computeOffset(taps, P);
    expect(c.offsetSec).toBeCloseTo(-0.02, 2);
  });
  it('мало данных → 0', () => {
    expect(computeOffset([0.1], 0.5).offsetSec).toBe(0);
  });
});

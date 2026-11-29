import { describe, it, expect } from 'vitest';
import { Probe } from './probe';
import type { Transport, LoopSchedule, FiredEvent, SegmentProvider } from './types';

/** Поддельный транспорт: позволяет вручную «выстрелить» событием. */
class FakeTransport implements Transport<string> {
  readonly kind = 'lookahead' as const;
  playing = false;
  private cb: ((e: FiredEvent<string>) => void) | null = null;
  setSchedule(_s: LoopSchedule<string>): void {}
  start(): void { this.playing = true; }
  stop(): void { this.playing = false; }
  setBpm(_b: number): void {}
  positionTick(): number { return 0; }
  onFire(cb: (e: FiredEvent<string>) => void): void { this.cb = cb; }
  setProgram(_p: SegmentProvider<string> | null): void {}
  onSegment(_cb: (index: number, meta: unknown) => void): void {}
  onEnd(_cb: () => void): void {}
  fire(e: FiredEvent<string>): void { this.cb?.(e); }
}

describe('Probe', () => {
  it('считает late, lead и прокидывает событие пользователю', () => {
    let now = 0;
    const inner = new FakeTransport();
    const probe = new Probe(inner, () => now, 120, 24);
    const got: FiredEvent<string>[] = [];
    probe.onFire((e) => got.push(e));
    probe.start();

    now = 1.0;
    inner.fire({ payload: 'a', audioTime: 1.05, globalTick: 0 }); // lead +50ms
    inner.fire({ payload: 'b', audioTime: 0.99, globalTick: 24 }); // late (−10ms)

    const s = probe.stats();
    expect(s.fired).toBe(2);
    expect(s.late).toBe(1);
    expect(s.minLeadMs).toBeCloseTo(-10, 6);
    expect(got.map((e) => e.payload)).toEqual(['a', 'b']);
  });

  it('интервальная ошибка = отклонение факта от идеала', () => {
    let now = 0;
    const inner = new FakeTransport();
    const probe = new Probe(inner, () => now, 120, 24);
    probe.start();
    // идеал для 24 тиков при 120 = 0.5с; дадим 0.52с → ошибка 20мс
    inner.fire({ payload: 'a', audioTime: 1.0, globalTick: 0 });
    inner.fire({ payload: 'b', audioTime: 1.52, globalTick: 24 });
    expect(probe.stats().maxIntervalErrMs).toBeCloseTo(20, 4);
  });
});

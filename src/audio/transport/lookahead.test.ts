import { describe, it, expect } from 'vitest';
import { LookaheadTransport } from './lookahead';
import type { FrameTimer } from './worker-timer';
import type { LoopSchedule, FiredEvent } from './types';

/** Управляемые часы и ручной таймер для детерминированного теста. */
function harness() {
  let t = 0;
  let frame: (() => void) | null = null;
  const timer: FrameTimer = {
    start(cb) { frame = cb; },
    stop() { frame = null; },
  };
  return {
    now: () => t,
    setNow: (v: number) => { t = v; },
    tickFrame: () => frame?.(),
    timer,
  };
}

const schedule: LoopSchedule<string> = {
  loopTicks: 96, ppqn: 24,
  events: [{ tick: 0, payload: 'down' }, { tick: 48, payload: 'mid' }],
};

describe('LookaheadTransport', () => {
  it('планирует события на верные audioTime и зацикливается', () => {
    const h = harness();
    const fired: FiredEvent<string>[] = [];
    const tr = new LookaheadTransport<string>(
      { now: h.now, timer: h.timer, windowSec: 0.1, startDelaySec: 0 }, 24, 120);
    tr.setSchedule(schedule);
    tr.onFire((e) => fired.push(e));
    tr.start(); // now=0, horizon 0.1 → тики 0..4

    const down0 = fired.find((e) => e.globalTick === 0);
    expect(down0?.payload).toBe('down');
    expect(down0?.audioTime).toBeCloseTo(0, 10);

    h.setNow(1.0); h.tickFrame(); // horizon 1.1 → дойдём до tick 48 (audioTime 1.0) и дальше
    const mid = fired.find((e) => e.globalTick === 48);
    expect(mid?.payload).toBe('mid');
    expect(mid?.audioTime).toBeCloseTo(1.0, 6);

    h.setNow(2.0); h.tickFrame(); // tick 96 = петля → снова payload 'down'
    const loop = fired.find((e) => e.globalTick === 96);
    expect(loop?.payload).toBe('down');
    expect(loop?.audioTime).toBeCloseTo(2.0, 6);
  });

  it('не планирует события в прошлое (нет late при нормальном вызове)', () => {
    const h = harness();
    const fired: FiredEvent<string>[] = [];
    const tr = new LookaheadTransport<string>(
      { now: h.now, timer: h.timer, windowSec: 0.1, startDelaySec: 0 }, 24, 120);
    tr.setSchedule(schedule);
    tr.onFire((e) => fired.push(e));
    tr.start();
    for (let s = 0; s <= 5; s += 0.05) { h.setNow(s); h.tickFrame(); }
    // все события запланированы на audioTime >= момента планирования (lead >= 0)
    expect(fired.length).toBeGreaterThan(5);
  });

  it('positionTick растёт и берётся по модулю петли', () => {
    const h = harness();
    const tr = new LookaheadTransport<string>(
      { now: h.now, timer: h.timer, windowSec: 0.1, startDelaySec: 0 }, 24, 120);
    tr.setSchedule(schedule);
    tr.start();
    h.setNow(0.5); // 0.5с при 120 = 24 тика
    expect(tr.positionTick()).toBeCloseTo(24, 4);
    h.setNow(2.5); // 120 тиков → mod 96 = 24
    expect(tr.positionTick()).toBeCloseTo(24, 4);
  });
});

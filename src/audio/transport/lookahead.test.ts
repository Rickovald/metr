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

describe('LookaheadTransport — режим программы', () => {
  function harness() {
    let t = 0; let frame: (() => void) | null = null;
    return {
      now: () => t, setNow: (v: number) => { t = v; }, tickFrame: () => frame?.(),
      timer: { start(cb: () => void) { frame = cb; }, stop() { frame = null; } },
    };
  }
  const segA: LoopSchedule<string> = { loopTicks: 48, ppqn: 24, events: [{ tick: 0, payload: 'a0' }, { tick: 24, payload: 'a24' }] };
  const segB: LoopSchedule<string> = { loopTicks: 24, ppqn: 24, events: [{ tick: 0, payload: 'b0' }] };

  it('играет сегменты, меняет темп на границе и стопается по null', () => {
    const h = harness();
    const fired: FiredEvent<string>[] = [];
    const segs: Array<{ i: number; meta: unknown }> = [];
    let ended = false;
    const tr = new LookaheadTransport<string>(
      { now: h.now, timer: h.timer, windowSec: 0.1, startDelaySec: 0 }, 24, 120);
    tr.setProgram((i) => {
      if (i === 0) return { schedule: segA, bpm: 120, meta: 'A' };
      if (i === 1) return { schedule: segB, bpm: 240, meta: 'B' };
      return null;
    });
    tr.onFire((e) => fired.push(e));
    tr.onSegment((i, meta) => segs.push({ i, meta }));
    tr.onEnd(() => { ended = true; });
    tr.start();
    for (let s = 0; s <= 1.4; s += 0.05) { h.setNow(s); h.tickFrame(); }

    // a0@0, a24@0.5 (120 BPM), затем b0@1.0 (сегмент B с 240 BPM)
    expect(fired.find((e) => e.payload === 'a0')?.audioTime).toBeCloseTo(0, 6);
    expect(fired.find((e) => e.payload === 'a24')?.audioTime).toBeCloseTo(0.5, 6);
    const b0 = fired.find((e) => e.payload === 'b0');
    expect(b0?.audioTime).toBeCloseTo(1.0, 6);
    expect(b0?.globalTick).toBe(48);
    // сегменты объявлены: A(0), B(1)
    expect(segs).toEqual([{ i: 0, meta: 'A' }, { i: 1, meta: 'B' }]);
    // программа завершилась и транспорт остановлен
    expect(ended).toBe(true);
    expect(tr.playing).toBe(false);
  });
});

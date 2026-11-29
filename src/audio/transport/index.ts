/** Фабрика транспорта: самописный lookahead-планировщик (ADR-1, гипотеза H1 закрыта в его пользу). */
import { TIMING } from '../../config/constants';
import type { Transport } from './types';
import { LookaheadTransport } from './lookahead';
import { createWorkerTimer } from './worker-timer';

const MS = 1000;

export function createTransport<P>(ctx: AudioContext, ppqn: number, bpm: number): Transport<P> {
  return new LookaheadTransport<P>(
    { now: () => ctx.currentTime, timer: createWorkerTimer(TIMING.LOOKAHEAD_INTERVAL_MS),
      windowSec: TIMING.LOOKAHEAD_WINDOW_MS / MS, startDelaySec: TIMING.START_DELAY_MS / MS },
    ppqn, bpm,
  );
}

export type { Transport, TransportKind, LoopSchedule, FiredEvent, SchedEvent, ProgramSegment, SegmentProvider } from './types';
export { Probe, type ProbeStats } from './probe';

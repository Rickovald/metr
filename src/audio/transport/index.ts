/** Фабрика транспорта: по виду собирает реализацию с зависимостями из констант. */
import { TIMING } from '../../config/constants';
import type { Transport, TransportKind } from './types';
import { DeadOnTransport } from './deadon';
import { LookaheadTransport } from './lookahead';
import { createWorkerTimer } from './worker-timer';

const MS = 1000;

export function createTransport<P>(
  kind: TransportKind, ctx: AudioContext, ppqn: number, bpm: number,
): Transport<P> {
  if (kind === 'deadon') {
    return new DeadOnTransport<P>(
      { ctx, lookaheadMs: TIMING.DEADON_LOOKAHEAD_MS, intervalMs: TIMING.DEADON_INTERVAL_MS,
        scheduler: TIMING.DEADON_SCHEDULER },
      ppqn, bpm,
    );
  }
  return new LookaheadTransport<P>(
    { now: () => ctx.currentTime, timer: createWorkerTimer(TIMING.LOOKAHEAD_INTERVAL_MS),
      windowSec: TIMING.LOOKAHEAD_WINDOW_MS / MS, startDelaySec: TIMING.START_DELAY_MS / MS },
    ppqn, bpm,
  );
}

export type { Transport, TransportKind, LoopSchedule, FiredEvent, SchedEvent, ProgramSegment, SegmentProvider } from './types';
export { Probe, type ProbeStats } from './probe';

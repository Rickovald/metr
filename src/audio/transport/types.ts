/**
 * Общий контракт планировщика. Две реализации (dead-on и свой lookahead)
 * читают одно расписание и зовут onFire(payload, audioTime). См. ADR-1.
 */

/** Одно событие петли: payload на позиции tick (в пределах петли). */
export interface SchedEvent<P> {
  tick: number; // 0..loopTicks-1
  payload: P;
}

/** Расписание одной петли (такта). Повторяется бесконечно. */
export interface LoopSchedule<P> {
  loopTicks: number; // тиков в петле
  ppqn: number; // тиков в четверти
  events: Array<SchedEvent<P>>; // отсортированы по tick
}

/** Сработавшее событие: что и когда стартовать на часах AudioContext. */
export interface FiredEvent<P> {
  payload: P;
  audioTime: number;
  globalTick: number;
}

export type TransportKind = 'deadon' | 'lookahead';

export interface Transport<P> {
  readonly kind: TransportKind;
  setSchedule(s: LoopSchedule<P>): void;
  start(): void;
  stop(): void;
  setBpm(bpm: number): void;
  readonly playing: boolean;
  /** Текущая позиция в петле (дробный тик) для плейхеда, или 0. */
  positionTick(): number;
  onFire(cb: (e: FiredEvent<P>) => void): void;
}

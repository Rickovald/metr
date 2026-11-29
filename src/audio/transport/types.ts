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

/** Сегмент программы: одно расписание (круг/такт), сыгранное один раз, со своим BPM. */
export interface ProgramSegment<P> {
  schedule: LoopSchedule<P>;
  bpm: number;
  meta?: unknown; // метаданные для UI (круг, сегмент, фаза)
}

/** Провайдер сегментов: index → следующий сегмент, или null — программа завершена. */
export type SegmentProvider<P> = (index: number) => ProgramSegment<P> | null;

export type TransportKind = 'deadon' | 'lookahead';

export interface Transport<P> {
  readonly kind: TransportKind;
  setSchedule(s: LoopSchedule<P>): void;
  start(): void;
  stop(): void;
  setBpm(bpm: number): void;
  readonly playing: boolean;
  /** Текущая позиция в петле/сегменте (дробный тик) для плейхеда, или 0. */
  positionTick(): number;
  onFire(cb: (e: FiredEvent<P>) => void): void;

  /** Режим программы: null — обычный цикл одного расписания (метроном). */
  setProgram(provider: SegmentProvider<P> | null): void;
  /** Начат новый сегмент программы (с опережением до lookahead). */
  onSegment(cb: (index: number, meta: unknown) => void): void;
  /** Программа завершена (провайдер вернул null). */
  onEnd(cb: () => void): void;
}

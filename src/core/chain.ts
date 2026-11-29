/**
 * Цепочка сегментов, круги и темп-план. Чистые функции без браузера.
 * Один проход цепочки — «круг» (lap). Внутри круга BPM постоянен; меняется между кругами.
 * Движок разворачивает итерации в расписания (клик + guide); здесь — только структура и темп.
 */
import { TIMING } from '../config/constants';

export interface Segment {
  target: string; // id цели
  bars: number; // сколько тактов цели играть
}

export interface TempoPlan {
  start: number; // BPM первого круга
  everyLaps: number; // каждые N кругов менять темп
  delta: number; // на сколько BPM (может быть отрицательным)
  max: number; // предел, к которому идёт темп и на котором держится
}

export interface CountIn { on: boolean; bars: number; }

export interface Chain {
  id: string;
  name: string;
  segments: Segment[];
  laps: number; // 0 = без остановки
  countIn: CountIn;
  tempo: TempoPlan | null; // null = постоянный темп (= текущий BPM клика)
}

/** BPM круга lap (0-based). Без плана — постоянный baseBpm. */
export function lapBpm(tempo: TempoPlan | null, baseBpm: number, lap: number): number {
  if (!tempo) return clampGlobal(baseBpm);
  const every = Math.max(1, Math.floor(tempo.everyLaps));
  const steps = Math.floor(lap / every);
  let bpm = tempo.start + steps * tempo.delta;
  // tempo.max — предел, к которому движемся и на котором держимся
  if (tempo.delta >= 0) bpm = Math.min(bpm, tempo.max);
  else bpm = Math.max(bpm, tempo.max);
  return clampGlobal(bpm);
}

function clampGlobal(bpm: number): number {
  return Math.min(TIMING.BPM_MAX, Math.max(TIMING.BPM_MIN, bpm));
}

export type Iter =
  | { phase: 'countin'; index: number; n: number; bpm: number }
  | {
      phase: 'seg'; index: number; lap: number; segIndex: number;
      target: string; bars: number; bpm: number;
    };

/** Число count-in итераций (click-такты перед первым кругом). */
export function countInIterations(chain: Chain): number {
  return chain.countIn.on ? Math.max(0, chain.countIn.bars) : 0;
}

/** Число seg-итераций всего, или null если бесконечно (laps=0). */
export function segIterations(chain: Chain): number | null {
  const segs = chain.segments.length;
  if (segs === 0) return 0;
  if (chain.laps <= 0) return null;
  return chain.laps * segs;
}

/** Всего итераций программы, или null если бесконечно. */
export function iterationCount(chain: Chain): number | null {
  const seg = segIterations(chain);
  if (seg === null) return null;
  return countInIterations(chain) + seg;
}

/** Описание итерации по глобальному индексу, или null — программа закончилась. */
export function describeIteration(chain: Chain, baseBpm: number, index: number): Iter | null {
  if (index < 0) return null;
  const ci = countInIterations(chain);
  const startBpm = lapBpm(chain.tempo, baseBpm, 0);
  if (index < ci) {
    return { phase: 'countin', index, n: index, bpm: startBpm };
  }
  const segs = chain.segments.length;
  if (segs === 0) return null;
  const j = index - ci;
  const lap = Math.floor(j / segs);
  if (chain.laps > 0 && lap >= chain.laps) return null;
  const segIndex = j % segs;
  const seg = chain.segments[segIndex];
  if (!seg) return null;
  return {
    phase: 'seg', index, lap, segIndex,
    target: seg.target, bars: seg.bars,
    bpm: lapBpm(chain.tempo, baseBpm, lap),
  };
}

export function defaultChain(id: string): Chain {
  return {
    id, name: 'Новая цепочка', segments: [],
    laps: 0, countIn: { on: false, bars: 1 }, tempo: null,
  };
}

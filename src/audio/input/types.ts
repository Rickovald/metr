/** Источник ударов игрока: кнопка/клавиши или микрофон. Время — в шкале AudioContext. */
export interface PlayerHit {
  time: number; // ctx audioTime удара
  peakDb?: number; // пик для динамики (только микрофон)
}

export interface HitSource {
  start(onHit: (h: PlayerHit) => void): Promise<void> | void;
  stop(): void;
  /** Текущий входной уровень 0..1 для индикатора (микрофон), иначе 0. */
  level(): number;
}

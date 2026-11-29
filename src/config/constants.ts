/**
 * ВСЕ настраиваемые числа проекта. Меняется только этот файл.
 * В src/core и src/audio магические числа запрещены (ESLint no-magic-numbers).
 */

// ─────────────────────────────────────────────────────────── TIMING
export const TIMING = {
  /** Тиков в четверти. 24 = стандарт MIDI clock; делится на все 8 сеток. */
  PPQ: 24,
  BPM_MIN: 20,
  BPM_MAX: 300,
  BPM_DEFAULT: 120,
  /** Шаг изменения BPM стрелками/колесом. При tap точность до 0.1. */
  BPM_STEP: 1,
  /** Окно усреднения tap-темпо, мс: интервалы старше отбрасываются. */
  TAP_WINDOW_MS: 2500,
  /** Минимум нажатий для расчёта tap. */
  TAP_MIN_TAPS: 2,
  /** Транспорт по умолчанию: 'deadon' | 'lookahead'. */
  TRANSPORT_DEFAULT: 'deadon' as 'deadon' | 'lookahead',
  /** dead-on: окно упреждения и интервал опроса, мс. */
  /** dead-on бэкенд: 'interval' (основной поток) | 'worker' (устойчив в фоне). */
  DEADON_SCHEDULER: 'worker' as 'interval' | 'worker',
  DEADON_LOOKAHEAD_MS: 50,
  DEADON_INTERVAL_MS: 20,
  /** Свой планировщик: окно упреждения и интервал worker-таймера, мс. */
  LOOKAHEAD_WINDOW_MS: 100,
  LOOKAHEAD_INTERVAL_MS: 25,
  /** Задержка перед первым событием после start(), чтобы успеть запланировать, мс. */
  START_DELAY_MS: 120,
} as const;

// ─────────────────────────────────────────────────────────── GRID
/** Длительности сетки (прямые), в порядке отображения. */
export const GRID_DURATIONS = ['1/4', '1/8', '1/16', '1/32'] as const;
export type GridDuration = (typeof GRID_DURATIONS)[number];

/** Тиков на одну прямую длительность. */
export const DURATION_TICKS: Record<GridDuration, number> = {
  '1/4': 24,
  '1/8': 12,
  '1/16': 6,
  '1/32': 3,
};

export const GRID = {
  DURATION_DEFAULT: '1/4' as GridDuration,
  TRIPLET_DEFAULT: false,
  /** Числитель триоли: 3 ноты в месте 2 → множитель 2/3. */
  TRIPLET_NUM: 2,
  TRIPLET_DEN: 3,
  METER_NUM_MIN: 1,
  METER_NUM_MAX: 16,
  METER_NUM_DEFAULT: 4,
  /** Допустимые знаменатели размера. */
  DENOMINATORS: [4, 8] as const,
  METER_DEN_DEFAULT: 4 as 4 | 8,
  /**
   * Авто-голос по секции такта. Ключ — длительность секции, на которую попадает
   * позиция (самая крупная бинарная). Значение — индекс голоса (Бип 0..4).
   */
  SECTION_VOICE: {
    bar: 0, // целый такт / сильная доля
    half: 0,
    quarter: 1,
    eighth: 2,
    sixteenth: 3,
    thirtysecond: 4,
  } as const,
} as const;

// ─────────────────────────────────────────────────────────── SOUND
export const LEVEL = {
  MIN: 0,
  MAX: 5,
  /** Уровень по умолчанию для новых нот (перекрывается последним использованным). */
  DEFAULT: 5,
  /** дБ на уровне 1 (самый тихий звучащий). Каждый уровень +STEP_DB, уровень 5 = 0 дБ. */
  BASE_DB: -24,
  STEP_DB: 6,
} as const;

export const SOUND = {
  /** 5 бипов: частота (Гц) и длительность (мс). Мельче секция → выше и короче. */
  VOICES: [
    { freq: 1760, durMs: 40 }, // Бип 0 — сильная доля
    { freq: 1320, durMs: 35 }, // Бип 1 — четверти
    { freq: 990, durMs: 30 }, // Бип 2 — восьмые
    { freq: 760, durMs: 25 }, // Бип 3 — шестнадцатые
    { freq: 560, durMs: 20 }, // Бип 4 — 32-е
  ],
  /** Длительность атаки/спада огибающей бипа, сек. */
  ATTACK_S: 0.001,
  RELEASE_S: 0.012,
  MASTER_DEFAULT: 0.8,
  /** Сэмпл: максимальная длина после обрезки, сек; целевой пик нормализации. */
  SAMPLE_MAX_S: 2,
  SAMPLE_PEAK: 0.98,
} as const;

// ─────────────────────────────────────────────────────────── CHAIN
export const CHAIN = {
  COUNTIN_MIN: 1,
  COUNTIN_MAX: 8,
  COUNTIN_DEFAULT: 1,
  LAPS_DEFAULT: 0, // 0 = без остановки
  TEMPO_EVERY_LAPS_DEFAULT: 2,
  TEMPO_DELTA_DEFAULT: 5,
  SEG_BARS_DEFAULT: 4,
  TARGET_LEVEL_DEFAULT: 3,
} as const;

// ─────────────────────────────────────────────────────────── GUIDE
export const GUIDE = {
  /** Тон guide-щелчка цели: частота (Гц) и длительность (мс). */
  FREQ: 2400,
  DUR_MS: 28,
  VOL_DEFAULT: 0.7,
  ON_DEFAULT: false,
} as const;

// ─────────────────────────────────────────────────────────── STRICTNESS
export const STRICTNESS = {
  /** Нижняя граница полуокна (разрешение детектора), мс. */
  MIN_WINDOW_MS: 3,
  DEFAULT: 1,
  /** Пресеты: окна в долях шага ноты (± полуокно), допуск динамики в уровнях. */
  PRESETS: [
    { name: 'Добрый глуховатый препод', exact: 0.20, close: 0.35, edge: 0.50, dynTol: 2 },
    { name: 'Учитель музыкалки', exact: 0.12, close: 0.25, edge: 0.40, dynTol: 1 },
    { name: 'Сессионщик', exact: 0.08, close: 0.16, edge: 0.30, dynTol: 1 },
    { name: 'Студийный продюсер', exact: 0.05, close: 0.10, edge: 0.20, dynTol: 0.5 },
    { name: 'Теренс Флетчер — «Not my tempo»', exact: 0.025, close: 0.05, edge: 0.10, dynTol: 0 },
  ],
} as const;

// ─────────────────────────────────────────────────────────── CHECK
export const CHECK = {
  MODE_DEFAULT: 'off' as 'off' | 'button' | 'mic',
  REALTIME_DEFAULT: true,
  DYN_DEFAULT: false,
  /** Как долго держать метку/решение после закрытия окна ноты, мс. */
  DECISION_MARGIN_MS: 20,
} as const;

// ─────────────────────────────────────────────────────────── DETECTOR (микрофон)
export const DETECTOR = {
  FFT: 512,
  HOP: 128,
  /** Окно адаптивного порога, мс. */
  THRESH_WINDOW_MS: 1000,
  K_MAD: 3,
  /** Защитный интервал от двойных срабатываний, мс. */
  GUARD_MS: 30,
  /** Доля нарастания для уточнения времени атаки по огибающей. */
  REFINE_FRAC: 0.5,
  /** Чувствительность по умолчанию (множитель k). */
  SENS_DEFAULT: 1,
  /** Перевзвод: срабатывание по фронту, новый удар только после спада новизны ниже thr*REARM. */
  REARM: 0.5,
  /** Минимальный пик для срабатывания (отсекает шум/тишину). */
  FLOOR: 0.0015,
} as const;

// ─────────────────────────────────────────────────────────── LATENCY
export const LATENCY = {
  /** Поправка по умолчанию для режима «Кнопка», мс (мышь/тач ~ дрожание). */
  BUTTON_MS: 0,
  CALIB_BARS_DEFAULT: 4,
  /** Доля выбросов для отбрасывания (MAD). */
  OUTLIER_K: 3,
} as const;

// ─────────────────────────────────────────────────────────── DYNAMICS
export const DYNAMICS = {
  P_LOW: 10,
  P_HIGH: 90,
  MIN_HITS: 8,
  MODE_DEFAULT: 'adaptive' as 'adaptive' | 'calibration',
} as const;

// ─────────────────────────────────────────────────────────── UI
export const UI = {
  CELL_H: 46,
  CELL_MIN_W: 26,
  CELL_GAP: 4,
  ROLL_LABEL_W: 64,
  /** Цвета уровней 0..5 (0 — серая метка). */
  LEVEL_COLORS: [
    '#555b66', // 0
    '#6b5a2e',
    '#8a7020',
    '#b8901a',
    '#e0ad14',
    '#ffc40c', // 5
  ],
  PLAYHEAD_COLOR: '#ff5a3c',
  /** Пикселей вертикального перетаскивания на один уровень громкости. */
  DRAG_PX_PER_LEVEL: 9,
  /** Порог, после которого жест считается перетаскиванием, а не кликом, px. */
  DRAG_THRESHOLD_PX: 4,
  /** Радиус попадания по off-grid метке, px. */
  HIT_RADIUS: 7,
  /** Частота опроса позиции для плейхеда не ограничиваем (rAF). Метка off-grid — ширина px. */
  OFFGRID_W: 5,
  GRID_LINE: '#2a3340',
  BEAT_LINE: '#45566b',
  CELL_EMPTY: '#1d2530',
  BG: '#121820',
} as const;

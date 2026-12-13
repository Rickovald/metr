/**
 * Встроенная библиотека по умолчанию: 4 цепочки-пресета и их цели.
 * Засевается на чистом старте (пустое хранилище) в main.ts.
 *
 * Данные — самодостаточные бандлы (ChainFile): цель/клик вшиты, цели между
 * цепочками дедуплицируются по id (общая «8-е: синкопа»). Парсятся через
 * parseChain(), поэтому проходят ту же валидацию, что и обычный импорт.
 * Нейминг целей: [сетка] + мнемоника акцентов/пропусков. Теги — из DEFAULT_TAGS.
 *
 * ВНИМАНИЕ: файл сгенерирован scripts/gen_defaults.py по экспортам из
 * scripts/defaults/sources/. Правьте там и перегенерируйте, либо правьте здесь.
 */
import { parseChain, type ChainFile, type Target } from './io';
import type { Chain } from './chain';
import type { Pattern } from './pattern';

export const DEFAULT_CHAIN_FILES: ChainFile[] = [
  {
    "app": "metr",
    "kind": "chain",
    "version": 1,
    "id": "c-mx23lpn6-1",
    "name": "Разминка",
    "segments": [
      {
        "target": "t-mx7iq6g8-3",
        "bars": 8
      },
      {
        "target": "t-mx35498t-1",
        "bars": 8
      },
      {
        "target": "t-mx23n5lq-3",
        "bars": 8
      },
      {
        "target": "t-mx7ip61k-1",
        "bars": 8
      },
      {
        "target": "t-mx351lzy-1",
        "bars": 8
      },
      {
        "target": "t-mx23n5lq-3",
        "bars": 8
      }
    ],
    "laps": 0,
    "countIn": {
      "on": true,
      "bars": 1
    },
    "segCountIn": {
      "on": true,
      "bars": 1
    },
    "tempo": null,
    "targets": [
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mx7iq6g8-3",
        "name": "8-е: синкопа",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-warmup",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mx35498t-1",
        "name": "4-е",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/4",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/4"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/4"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/4"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/4"
          }
        ],
        "tags": [
          "tag-warmup"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mx23n5lq-3",
        "name": "8-е",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 12,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 60,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 84,
            "level": 5,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-warmup"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mx7ip61k-1",
        "name": "16-е",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 5,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-warmup",
          "tag-technique"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mx351lzy-1",
        "name": "8-е триоли",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": true
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8T"
          },
          {
            "tick": 8,
            "level": 4,
            "grid": "1/8T"
          },
          {
            "tick": 16,
            "level": 4,
            "grid": "1/8T"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/8T"
          },
          {
            "tick": 32,
            "level": 4,
            "grid": "1/8T"
          },
          {
            "tick": 40,
            "level": 4,
            "grid": "1/8T"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/8T"
          },
          {
            "tick": 56,
            "level": 4,
            "grid": "1/8T"
          },
          {
            "tick": 64,
            "level": 4,
            "grid": "1/8T"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/8T"
          },
          {
            "tick": 80,
            "level": 4,
            "grid": "1/8T"
          },
          {
            "tick": 88,
            "level": 4,
            "grid": "1/8T"
          }
        ],
        "tags": [
          "tag-warmup",
          "tag-coord"
        ]
      }
    ],
    "click": {
      "app": "metr",
      "kind": "click",
      "version": 1,
      "bpm": 80,
      "master": 1,
      "meter": {
        "num": 4,
        "den": 4
      },
      "grid": {
        "duration": "1/8",
        "triplet": false
      },
      "notes": [
        {
          "tick": 0,
          "voice": 2,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 24,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 48,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 72,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        }
      ]
    },
    "tags": [
      "tag-warmup"
    ]
  },
  {
    "app": "metr",
    "kind": "chain",
    "version": 1,
    "id": "c-mxp1y0-1",
    "name": "16-е с пропусками",
    "segments": [
      {
        "target": "t-mxp1y01-1",
        "bars": 4
      },
      {
        "target": "t-mxp1y02-1",
        "bars": 4
      },
      {
        "target": "t-mxp1y03-1",
        "bars": 4
      },
      {
        "target": "t-mxp1y04-1",
        "bars": 4
      },
      {
        "target": "t-mxp1y05-1",
        "bars": 4
      },
      {
        "target": "t-mxp1y06-1",
        "bars": 4
      },
      {
        "target": "t-mxp1y07-1",
        "bars": 4
      },
      {
        "target": "t-mxp1y08-1",
        "bars": 4
      }
    ],
    "laps": 0,
    "countIn": {
      "on": true,
      "bars": 1
    },
    "segCountIn": {
      "on": true,
      "bars": 1
    },
    "tempo": null,
    "targets": [
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxp1y01-1",
        "name": "16-е: Р · И т",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-technique",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxp1y02-1",
        "name": "16-е: Р т И ·",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-technique",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxp1y03-1",
        "name": "16-е: Р т · т",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-technique",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxp1y04-1",
        "name": "16-е: Р · · т",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-technique",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxp1y05-1",
        "name": "16-е: · т И т",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 6,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-technique",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxp1y06-1",
        "name": "16-е: · т · т",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 6,
            "level": 4,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 4,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 4,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 4,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 4,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 4,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 4,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 4,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-technique",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxp1y07-1",
        "name": "16-е: микс по долям",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 5,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-technique",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxp1y08-1",
        "name": "16-е: фанк-синкопа",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-technique",
          "tag-coord"
        ]
      }
    ],
    "click": {
      "app": "metr",
      "kind": "click",
      "version": 1,
      "bpm": 70,
      "master": 1,
      "meter": {
        "num": 4,
        "den": 4
      },
      "grid": {
        "duration": "1/8",
        "triplet": false
      },
      "notes": [
        {
          "tick": 0,
          "voice": 2,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 24,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 48,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 72,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        }
      ]
    },
    "tags": [
      "tag-technique",
      "tag-coord"
    ]
  },
  {
    "app": "metr",
    "kind": "chain",
    "version": 1,
    "id": "c-mxm1y0-1",
    "name": "Маятник 16",
    "segments": [
      {
        "target": "t-mxm1y01-1",
        "bars": 4
      },
      {
        "target": "t-mxm1y02-1",
        "bars": 4
      },
      {
        "target": "t-mxm1y03-1",
        "bars": 4
      },
      {
        "target": "t-mxm1y04-1",
        "bars": 4
      },
      {
        "target": "t-mxm1y05-1",
        "bars": 4
      },
      {
        "target": "t-mxm1y06-1",
        "bars": 4
      },
      {
        "target": "t-mxm1y07-1",
        "bars": 4
      }
    ],
    "laps": 0,
    "countIn": {
      "on": true,
      "bars": 1
    },
    "segCountIn": {
      "on": true,
      "bars": 1
    },
    "tempo": null,
    "targets": [
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxm1y01-1",
        "name": "8-е: акцент на И",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 12,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 24,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 48,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 60,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 72,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 84,
            "level": 5,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-coord",
          "tag-technique"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxm1y02-1",
        "name": "16-е: акцент РАЗ та и та",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxm1y03-1",
        "name": "16-е: акцент раз ТА и та",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxm1y04-1",
        "name": "16-е: акцент раз та И та",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxm1y05-1",
        "name": "16-е: акцент раз та и ТА",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 5,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxm1y06-1",
        "name": "16-е: акценты 3+3+2",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 3,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-coord",
          "tag-technique"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxm1y07-1",
        "name": "16-е: акцент каждую 3-ю",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/16",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 6,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 18,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 24,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 30,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 42,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 48,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 54,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 66,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/16"
          },
          {
            "tick": 78,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/16"
          },
          {
            "tick": 90,
            "level": 5,
            "grid": "1/16"
          }
        ],
        "tags": [
          "tag-coord",
          "tag-technique"
        ]
      }
    ],
    "click": {
      "app": "metr",
      "kind": "click",
      "version": 1,
      "bpm": 70,
      "master": 1,
      "meter": {
        "num": 4,
        "den": 4
      },
      "grid": {
        "duration": "1/8",
        "triplet": false
      },
      "notes": [
        {
          "tick": 0,
          "voice": 2,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 24,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 48,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 72,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        }
      ]
    },
    "tags": [
      "tag-coord",
      "tag-technique"
    ]
  },
  {
    "app": "metr",
    "kind": "chain",
    "version": 1,
    "id": "c-mxs1y0-1",
    "name": "Синкопы v2",
    "segments": [
      {
        "target": "t-mx7iq6g8-3",
        "bars": 8
      },
      {
        "target": "t-mxhfw7rc-1",
        "bars": 8
      },
      {
        "target": "t-mxs1y03-1",
        "bars": 8
      },
      {
        "target": "t-mxs1y04-1",
        "bars": 8
      },
      {
        "target": "t-mxs1y05-1",
        "bars": 4
      },
      {
        "target": "t-mxs1y06-1",
        "bars": 4
      },
      {
        "target": "t-mxs1y07-1",
        "bars": 4
      }
    ],
    "laps": 0,
    "countIn": {
      "on": true,
      "bars": 1
    },
    "segCountIn": {
      "on": true,
      "bars": 1
    },
    "tempo": null,
    "targets": [
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mx7iq6g8-3",
        "name": "8-е: синкопа",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-warmup",
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxhfw7rc-1",
        "name": "8-е: синкопа 2",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 84,
            "level": 3,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxs1y03-1",
        "name": "8-е: синкопа 3 (акцент на И)",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 84,
            "level": 5,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxs1y04-1",
        "name": "8-е: синкопа 4 (акцент И4)",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 12,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 24,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 48,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 60,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 84,
            "level": 5,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-coord"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxs1y05-1",
        "name": "8-е: тресилло 3+3+2",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-coord",
          "tag-technique"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxs1y06-1",
        "name": "8-е: тресилло + призраки",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 0,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 12,
            "level": 2,
            "grid": "1/8"
          },
          {
            "tick": 24,
            "level": 2,
            "grid": "1/8"
          },
          {
            "tick": 36,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 48,
            "level": 2,
            "grid": "1/8"
          },
          {
            "tick": 60,
            "level": 2,
            "grid": "1/8"
          },
          {
            "tick": 72,
            "level": 5,
            "grid": "1/8"
          },
          {
            "tick": 84,
            "level": 2,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-coord",
          "tag-technique"
        ]
      },
      {
        "app": "metr",
        "kind": "target",
        "version": 1,
        "id": "t-mxs1y07-1",
        "name": "8-е: затакт (акцент И4)",
        "meter": {
          "num": 4,
          "den": 4
        },
        "grid": {
          "duration": "1/8",
          "triplet": false
        },
        "notes": [
          {
            "tick": 24,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 48,
            "level": 3,
            "grid": "1/8"
          },
          {
            "tick": 84,
            "level": 5,
            "grid": "1/8"
          }
        ],
        "tags": [
          "tag-coord"
        ]
      }
    ],
    "click": {
      "app": "metr",
      "kind": "click",
      "version": 1,
      "bpm": 80,
      "master": 1,
      "meter": {
        "num": 4,
        "den": 4
      },
      "grid": {
        "duration": "1/8",
        "triplet": false
      },
      "notes": [
        {
          "tick": 0,
          "voice": 2,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 24,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 48,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        },
        {
          "tick": 72,
          "voice": 3,
          "level": 5,
          "grid": "1/4"
        }
      ]
    },
    "tags": [
      "tag-coord",
      "tag-technique"
    ]
  }
];

export interface DefaultLibrary {
  chains: Chain[];
  targets: Target[];
  click: Pattern | null;
}

/** Развернуть встроенные бандлы в цепочки + уникальные цели (+ стартовый клик). */
export function buildDefaults(): DefaultLibrary {
  const chains: Chain[] = [];
  const targets: Target[] = [];
  const seen = new Set<string>();
  let click: Pattern | null = null;
  for (const file of DEFAULT_CHAIN_FILES) {
    const r = parseChain(file);
    if (!r.ok) continue; // данные валидные; на всякий случай просто пропускаем
    chains.push(r.chain);
    for (const t of r.targets) if (!seen.has(t.id)) { seen.add(t.id); targets.push(t); }
    if (!click && r.click) click = r.click;
  }
  return { chains, targets, click };
}

function unionIds(a: string[], b: string[]): string[] {
  const out = a.slice();
  for (const x of b) if (!out.includes(x)) out.push(x);
  return out;
}

/**
 * Перенести стандартные имя и теги дефолтов на уже существующие цепочки/цели
 * (сопоставление по id). Имя перезаписывается, теги объединяются (не теряем
 * то, что пользователь добавил сам). Возвращает true, если что-то совпало.
 * Чистая функция: мутирует переданные объекты, хранилищем не занимается.
 */
export function applyDefaultMeta(chains: Chain[], targets: Target[]): boolean {
  const def = buildDefaults();
  const dc = new Map(def.chains.map((c) => [c.id, c] as const));
  const dt = new Map(def.targets.map((t) => [t.id, t] as const));
  let touched = false;
  for (const c of chains) { const d = dc.get(c.id); if (d) { c.name = d.name; c.tags = unionIds(c.tags, d.tags); touched = true; } }
  for (const t of targets) { const d = dt.get(t.id); if (d) { t.name = d.name; t.tags = unionIds(t.tags, d.tags); touched = true; } }
  return touched;
}


/**
 * «Восстановить дефолты»: вернуть встроенные цепочки/цели в библиотеку.
 * Недостающие (по id) — добавляются, уже существующие дефолтные — сбрасываются
 * к исходному виду. Пользовательские (с другими id) не трогаются.
 * Чистая функция: мутирует переданные массивы, возвращает число ДОБАВЛЕННЫХ.
 */
export function restoreDefaultsInto(chains: Chain[], targets: Target[]): { chains: number; targets: number } {
  const def = buildDefaults();
  let nc = 0;
  let nt = 0;
  for (const t of def.targets) {
    const i = targets.findIndex((x) => x.id === t.id);
    if (i >= 0) targets[i] = t; else { targets.push(t); nt += 1; }
  }
  for (const c of def.chains) {
    const i = chains.findIndex((x) => x.id === c.id);
    if (i >= 0) chains[i] = c; else { chains.push(c); nc += 1; }
  }
  return { chains: nc, targets: nt };
}


/** «Восстановить встроенные цели»: добавить недостающие и сбросить дефолтные к исходным (по id); пользовательские не трогает. Возвращает число добавленных. */
export function restoreDefaultTargetsInto(targets: Target[]): number {
  const def = buildDefaults();
  let n = 0;
  for (const t of def.targets) {
    const i = targets.findIndex((x) => x.id === t.id);
    if (i >= 0) targets[i] = t; else { targets.push(t); n += 1; }
  }
  return n;
}

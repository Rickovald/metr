#!/usr/bin/env python3
"""
Генератор src/core/defaults.ts — встроенной библиотеки цепочек-пресетов.

Берёт экспортированные цепочки из scripts/defaults/sources/*.chain.json,
стандартизирует нейминг целей ([сетка] + мнемоника акцентов/пропусков),
проставляет теги на цепочки и цели и пишет самодостаточные бандлы (ChainFile)
в src/core/defaults.ts. Запуск: python3 -I scripts/gen_defaults.py
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC  = os.path.join(HERE, "defaults", "sources")
OUT  = os.path.join(HERE, "..", "src", "core", "defaults.ts")

# Разминка первой → стартовая цепочка и клик (80 bpm) на чистом старте.
ORDER = ["razminka.chain.json", "16-skips.chain.json",
         "mayatnik-16.chain.json", "sinkopy-v2.chain.json"]

W, T, S, C = "tag-warmup", "tag-technique", "tag-speed", "tag-coord"  # из DEFAULT_TAGS

CHAIN_TAGS = {
    "c-mx23lpn6-1": [W],      # Разминка
    "c-mxp1y0-1":   [T, C],   # 16-е с пропусками
    "c-mxm1y0-1":   [C, T],   # Маятник 16
    "c-mxs1y0-1":   [C, T],   # Синкопы v2
}

# id цели -> (новое имя, [теги])
TGT = {
    "t-mx7iq6g8-3": ("8-е: синкопа",            [W, C]),  # общая: Разминка + Синкопы v2
    "t-mx35498t-1": ("4-е",                      [W]),
    "t-mx23n5lq-3": ("8-е",                      [W]),
    "t-mx7ip61k-1": ("16-е",                     [W, T]),
    "t-mx351lzy-1": ("8-е триоли",               [W, C]),
    "t-mxp1y01-1": ("16-е: Р · И т",             [T, C]),
    "t-mxp1y02-1": ("16-е: Р т И ·",             [T, C]),
    "t-mxp1y03-1": ("16-е: Р т · т",             [T, C]),
    "t-mxp1y04-1": ("16-е: Р · · т",             [T, C]),
    "t-mxp1y05-1": ("16-е: · т И т",             [T, C]),
    "t-mxp1y06-1": ("16-е: · т · т",             [T, C]),
    "t-mxp1y07-1": ("16-е: микс по долям",       [T, C]),
    "t-mxp1y08-1": ("16-е: фанк-синкопа",        [T, C]),
    "t-mxm1y01-1": ("8-е: акцент на И",          [C, T]),
    "t-mxm1y02-1": ("16-е: акцент РАЗ та и та",  [C]),
    "t-mxm1y03-1": ("16-е: акцент раз ТА и та",  [C]),
    "t-mxm1y04-1": ("16-е: акцент раз та И та",  [C]),
    "t-mxm1y05-1": ("16-е: акцент раз та и ТА",  [C]),
    "t-mxm1y06-1": ("16-е: акценты 3+3+2",       [C, T]),
    "t-mxm1y07-1": ("16-е: акцент каждую 3-ю",   [C, T]),
    "t-mxhfw7rc-1": ("8-е: синкопа 2",                 [C]),
    "t-mxs1y03-1":  ("8-е: синкопа 3 (акцент на И)",   [C]),
    "t-mxs1y04-1":  ("8-е: синкопа 4 (акцент И4)",     [C]),
    "t-mxs1y05-1":  ("8-е: тресилло 3+3+2",            [C, T]),
    "t-mxs1y06-1":  ("8-е: тресилло + призраки",       [C, T]),
    "t-mxs1y07-1":  ("8-е: затакт (акцент И4)",        [C]),
}

def load(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return json.load(f)

files, seen, missing = [], set(), []
for name in ORDER:
    ch = load(name)
    assert ch["id"] in CHAIN_TAGS, f"нет тегов для цепочки {ch['id']}"
    ch["tags"] = list(CHAIN_TAGS[ch["id"]])
    for t in ch.get("targets", []):
        if t["id"] not in TGT:
            missing.append(t["id"]); continue
        t["name"], tg = TGT[t["id"]][0], TGT[t["id"]][1]
        t["tags"] = list(tg)
        seen.add(t["id"])
    files.append(ch)

assert not missing, f"цели без правила: {missing}"
for ch in files:
    for t in ch["targets"]:
        n = t["name"]
        assert not re.search(r"\b(pm|open|closed)\b", n, re.I), f"ярлык техники: {n}"
        assert not re.search(r"(^|[^-])\b16:", n), f"голый 16: в {n}"

HEADER = '''/**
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

export const DEFAULT_CHAIN_FILES: ChainFile[] = '''

FOOTER = ''';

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
'''

text = HEADER + json.dumps(files, ensure_ascii=False, indent=2) + FOOTER
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    f.write(text)
print(f"цепочек: {len(files)}, уникальных целей: {len(seen)} → {OUT}", file=sys.stderr)

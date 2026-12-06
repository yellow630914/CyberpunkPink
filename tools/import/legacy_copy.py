#!/usr/bin/env python3
"""暫定基本世界（engine/data 的 BASE_PACK）八種 → out/<種類>.json（IMP-39-legacy-copy；dev/work/AUDIT-base-kinds.md 第 7 節與總指揮審定）。

這八種沒有從設計書轉的轉換器（原本就是設計書的轉寫，或設計書就是這份暫定名單），所以原樣複製 engine/data 的 JSON：
ability、path、origin、arena_foe、deep_sea、maze_table、net_site、npc_life。**不改任何值、不補沒有的欄**。
- encounter 不搬（AUDIT 題 U1，等使用者決定）。
- origin 照現況搬，不補 kit_free、suggested（題 U2）。
- deep_sea 的 sediment、habit 是暫定猜測（題 U3），照搬。
- 讀 engine/data 底下的 JSON 原檔；BASE_PACK 的組法見 engine/data/index.ts（pick(true)）。
- 出處：每一筆的 doc 是複製來源的 JSON 檔，section 是該檔在 engine/data/index.ts SOURCES 記的設計書章節，line 是 0。

用法：python3 -I tools/import/legacy_copy.py [--out DIR] [--data DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
TOOL = 'tools/import/legacy_copy.py'
DATA = os.path.join(ROOT, 'engine', 'data')

# 種類 → (engine/data 底下的相對路徑, 出處的 section；暫定的標在字裡)
SOURCES: dict[str, tuple[str, str]] = {
    'ability': ('rules/abilities.json', 'SKILL_TREES 槍手、掮客、潛網者；SKILLS 1.3、1.9、1.10 節（M7-skill-net-data、M7-skill-netrunner-meat 逐筆翻好的）'),
    'path': ('rules/paths.json', 'SKILL_TREES 八棵路數與 40 個共鳴；SKILLS 1.3、1.9、1.10 節'),
    'origin': ('rules/origins.json', 'CHARACTER 第 2 節（缺 kit_free、suggested：AUDIT 題 U2，照現況）'),
    'arena_foe': ('world/arena_foes.json', 'LEWD_SYSTEM 6.3「現在的名單（暫定，十二位）」（暫定）'),
    'deep_sea': ('world/deep_sea.json', 'CYBERSPACE 8.6 節（sediment、habit 是暫定值，設計書寫未定：AUDIT 題 U3）（暫定）'),
    'maze_table': ('rules/maze_tables.json', 'CYBERSPACE 8.2 節「寶箱」與「獎品表」d6（只有籌碼與再擲的列；不完整、暫定）'),
    'net_site': ('world/net_sites.json', 'CYBERSPACE 渡口（固定潛網點）'),
    'npc_life': ('world/npc_life.json', 'NPC_SYSTEM 第 9 節（nl_poached 9.1；nl_relation 設計書寫明暫定）'),
}
KINDS = list(SOURCES)


def convert(data_dir: str | None = None) -> dict[str, tuple[list[dict], dict]]:
    base = data_dir or DATA
    res = {}
    for kind, (rel, section) in SOURCES.items():
        with open(os.path.join(base, rel), encoding='utf-8') as f:
            entries = json.load(f)
        doc = 'engine/data/' + rel
        res[kind] = (entries, {e['id']: {'doc': doc, 'section': section, 'line': 0} for e in entries})
    return res


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='engine/data 暫定基本世界八種原樣複製')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--data', default=DATA)
    a = ap.parse_args(argv)
    for kind, (entries, src) in convert(a.data).items():
        pack.write_kind(a.out, kind, entries, src, {'tool': TOOL, 'source': SOURCES[kind][0], 'count': len(entries), 'note': 'IMP-39 原樣複製，不改值'})
        print(f'{kind}: {len(entries)} 筆')
    return 0


if __name__ == '__main__':
    sys.exit(main())

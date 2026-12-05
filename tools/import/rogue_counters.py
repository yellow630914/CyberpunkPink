#!/usr/bin/env python3
"""流竄 AI 的計數器 `rogue_<id>`（AUDIT-quests AN1／Q4；IMP-19）。

QUESTS「流竄 AI 的線」各節的標題「### 名字（rg_<id>_）」每一個流竄 AI 一個計數器 `rogue_<id>`：範圍 −6～+6、起點 0（總指揮審定，AUDIT-quests 末尾；
QUESTS 共用的寫法還寫「−3～6」，兩邊不一致，列問題 AW6）。輸出 out/counter.json＋src；`--engine` 把它們補進 engine/data/rules/counters.json（已有的 id 不動）。

用法：python3 -I tools/import/rogue_counters.py [--out DIR] [--engine]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/content/QUESTS.md'
TOOL = 'tools/import/rogue_counters.py'
ENGINE = os.path.join(ROOT, 'engine', 'data', 'rules', 'counters.json')
RANGE = (-6, 6)
HEAD = re.compile(r'^(?P<name>.+?)（(?P<id>rg_[a-z0-9]+)_）$')


def convert(doc_path: str | None = None) -> dict:
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    start = next(h for h in hs if h.level == 2 and h.text.startswith('流竄 AI 的線（關係與感官）'))
    stop = next(h for h in hs if h.level == 3 and h.text.startswith('具名敵人的資料'))
    entries, src, unresolved = [], {}, []
    for h in hs:
        if h.level != 3 or not (start.line < h.line < stop.line):
            continue
        m = HEAD.match(h.text.strip())
        if not m:
            continue
        rid = m.group('id')[3:]
        e = {'id': f'rogue_{rid}', 'name': f'{m.group("name")}的親近', 'desc': f'流竄 AI「{m.group("name")}」的關係：疏遠（−）到親近（＋）。取代原本的好感數值（AUDIT-quests Q4、AN1）。', 'min': RANGE[0], 'max': RANGE[1], 'start': 0}
        probs = schema.check_entry(schema.load_schema('counter'), e)
        if probs:
            unresolved.append({'kind': 'counter', 'id': e['id'], 'class': 'schema', 'hold': True, 'line': h.line, 'reason': '；'.join(p['msg'] for p in probs)})
            continue
        entries.append(e)
        src[e['id']] = {'doc': DOC, 'section': f'流竄 AI 的線 / {h.text}', 'line': h.line}
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='流竄 AI 的計數器 rogue_<id>')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--engine', action='store_true', help='把沒有的補進 engine/data/rules/counters.json')
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'source': DOC, 'ticket': 'IMP-19', 'range': list(RANGE), 'count': len(r['entries'])}
    pack.write_kind(a.out, 'counter', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'counter.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    added = 0
    if a.engine:
        cur = json.load(open(ENGINE, encoding='utf-8'))
        have = {c['id'] for c in cur}
        for e in r['entries']:
            if e['id'] not in have:
                cur.append(e)
                added += 1
        with open(ENGINE, 'w', encoding='utf-8') as f:
            f.write(json.dumps(cur, ensure_ascii=False, indent=2) + '\n')
    print(f'counter：{len(r["entries"])} 個 rogue_<id>；engine 補 {added}；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

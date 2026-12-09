#!/usr/bin/env python3
"""生成 NPC 的規則：每區一筆 `npc_gen`＋名字池 `name_pool` → out/npc_gen.json、out/name_pool.json（工單 IMP-58；待修清單 0m）。

正式包以前沒有 `npc_gen`，所以第一次走進一區時不會生成住在那裡的人。這支把兩份設計書接起來：
- 人數、職業與勢力的權重、名字池的權重、獸化態度、主場風格、性別比例：NPC_SYSTEM 13.1、13.8（tools/import/npc_gen.py 的 convert，一個字不改）。
- 名字池：NPC_SYSTEM 13.2～13.6（同上；`name_pool` 照 npc_gen.py 原本的輸出，這裡每次重寫，免得 out/ 沒有就缺）。
- 出沒表的範本 `haunts`：NPCS 14.6（暫定；街區與設施要在 out/block.json 與地圖上，對不上的列丟掉並記在 unresolved）。
  生成的人從這一區的範本裡照權重挑 `npc_rule.haunt_count` 筆（features/npcs/generate.ts）。
id 是 `ng_<區 id>`（和 npc_gen.py 的 partial 一樣）；名稱用 out/district.json 的區名。

用法：python3 -I tools/import/world_npc_gen.py [--out DIR]
接在 world_geo.py（寫 block.json、special_map.json）與 world_people.py 之後。
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import npc_gen  # noqa: E402
import world_haunts  # noqa: E402
from world_common import OUT, load_doc, read_json, unres, validate, write_out  # noqa: E402

TOOL = 'tools/import/world_npc_gen.py'
GEN_DOC = 'docs/systems/NPC_SYSTEM.md'
GEN_SECTION = '13.1、13.8 各區的職業與勢力（npc_gen.py）；haunts：NPCS 14.6 生成 NPC 的出沒範本（IMP-58，暫定）'


def templates_by_district(doc, out: str = OUT) -> tuple[dict[str, list[dict]], dict[str, int], list[dict]]:
    """NPCS 14.6 → { 區: [範本…] }（沒有 district 欄，生成時補）、{ 區: 第一列的行號 }、不能用的列。"""
    blocks = {b['id']: b for b in read_json('block.json', out)}
    maps = {m['id']: m for m in read_json('special_map.json', out)}
    by: dict[str, list[dict]] = {}
    first: dict[str, int] = {}
    bad: list[dict] = []
    for r in world_haunts.parse_templates(doc):
        probs = world_haunts.place_problems(r['block'], r['facility'], blocks, maps)
        if not probs and blocks[r['block']]['district'] != r['district']:
            probs = [f"{r['block']} 屬於 {blocks[r['block']]['district']}，不是 {r['district']}"]
        if probs:
            bad.append(unres('npc_gen', r['district'], 'bad-place', r['line'], f"{r['block']} {r['facility'] or ''}".strip(), '；'.join(probs) + '，這一列不寫'))
            continue
        h = world_haunts.haunt_of(r, blocks)
        h.pop('district')
        if r['kind']:
            h['kind'] = list(r['kind'])
        by.setdefault(r['district'], []).append(h)
        first.setdefault(r['district'], r['line'])
    return by, first, bad


def convert(doc=None, out: str = OUT) -> dict:
    doc = doc or load_doc('NPCS')
    m = npc_gen.convert()
    names = {d['id']: d['name'] for d in read_json('district.json', out)}
    tmpl, first, bad = templates_by_district(doc, out)
    entries, src, unresolved = [], {}, list(bad)
    for d, e in m['districts'].items():
        eid = f'ng_{d}'
        entry = {'id': eid, 'name': f'{names.get(d, d)}的名單', **e}
        if d in tmpl:
            entry['haunts'] = tmpl[d]
        else:
            unresolved.append(unres('npc_gen', eid, 'missing', 0, d, 'NPCS 14.6 沒有這一區的出沒範本；生成的人到處都有（引擎的預設）'))
        entries.append(entry)
        src[eid] = {'doc': GEN_DOC, 'section': GEN_SECTION, 'line': 0}
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'pools': m['pools']}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='NPC_SYSTEM 13、NPCS 14.6 → npc_gen、name_pool')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    c = convert(out=a.out)
    v = validate('npc_gen', c['entries'], c['src'])
    write_out('npc_gen', v, c['unresolved'], TOOL, a.out)
    with open(os.path.join(a.out, 'name_pool.json'), 'w', encoding='utf-8') as f:
        json.dump(c['pools'], f, ensure_ascii=False, indent=2)
    print(f'npc_gen：{len(v["entries"])} 筆（沒過 {len(v["rejected"])}）；name_pool：{len(c["pools"])} 個')
    for k, r in v['rejected'].items():
        print(' ', k, r)
    return 1 if v['rejected'] else 0


if __name__ == '__main__':
    sys.exit(main())

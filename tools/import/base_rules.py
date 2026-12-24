#!/usr/bin/env python3
"""基本世界包要蓋掉的規則列（IMP-19；M7-engine-A 第「轉換器與介面要接的」）。

兩列。`deep_rule` 的 `terrain.mirror_foe` 寫成陣列 `["en_deep_reflection", "en_deep_reflection", "en_deep_reflection_v"]`
（和 `grade_by_depth` 的 `[4, 4, 5]` 對齊；兩隻倒影都在敵人轉換的輸出裡）。引擎資料 `deep_rules.json` 維持字串，所以這裡讀引擎現有的那一列、
只換 `mirror_foe`，其餘一個字不動（蓋掉的是整列，不是合併）。
`mech_rule` 的備援路線清單（`dev/work/mech-shops.md`；候選在 ITEMS 14.2「備援路線的清單」）同一個做法：讀引擎的 `mech_rules.json`，
只填 `routes` 的 `yard.pool`、`retire.pool`、`retire.guarantors`、`exclude`；`pay.by`（以機代酬）不開，價錢、機率、信譽照引擎。

輸出 out/deep_rule.json、out/mech_rule.json＋src；build_slice_a.py 把它合進切片 A 的包（倒影兩隻敵人在同一包裡，引用才查得到）；mech_rule 由 build_all.py 直接收進總包。

用法：python3 -I tools/import/base_rules.py [--out DIR]
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
TOOL = 'tools/import/base_rules.py'
ENGINE_ROW = os.path.join(ROOT, 'engine', 'data', 'rules', 'deep_rules.json')
MIRROR_FOE = ['en_deep_reflection', 'en_deep_reflection', 'en_deep_reflection_v']
SRC = {'doc': 'dev/work/M7-engine-A.md', 'section': '轉換器與介面要接的：基本世界包的 deep_rule（GA6、AP1 審定）；其餘欄位照 engine/data/rules/deep_rules.json', 'line': 124}

MECH_ROW = os.path.join(ROOT, 'engine', 'data', 'rules', 'mech_rules.json')
YARD_POOL = ['mf_mustang_2', 'mf_mustang_3', 'mf_m_40_wartime_type_1', 'mf_m_40_wartime_type_2', 'mf_salvager_1', 'mf_salvager_2', 'mf_salvager_3', 'mf_jury_mech_2', 'mf_jury_mech_3']
RETIRE_POOL = ['mf_mustang_2', 'mf_mustang_3', 'mf_m_40_wartime_type_2']
GUARANTORS = ['npc_lubo', 'npc_lian']
EXCLUDE = ['npc_jo', 'npc_mashiro']
MECH_DOC = 'docs/gear/ITEMS.md'


def convert() -> dict:
    rows = json.load(open(ENGINE_ROW, encoding='utf-8'))
    row = copy.deepcopy(next(r for r in rows if r['id'] == 'default'))
    unresolved: list[dict] = []
    row.setdefault('terrain', {})['mirror_foe'] = list(MIRROR_FOE)
    probs = schema.check_entry(schema.load_schema('deep_rule'), row)
    if probs:
        unresolved.append({'kind': 'deep_rule', 'id': 'default', 'class': 'schema', 'hold': True, 'reason': '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)})
        return {'entries': [], 'src': {}, 'unresolved': unresolved}
    return {'entries': [row], 'src': {'default': SRC}, 'unresolved': unresolved}


def convert_mech() -> dict:
    rows = json.load(open(MECH_ROW, encoding='utf-8'))
    row = copy.deepcopy(next(r for r in rows if r['id'] == 'default'))
    routes = row['routes']
    routes['yard']['pool'] = list(YARD_POOL)
    routes['retire']['pool'] = list(RETIRE_POOL)
    routes['retire']['guarantors'] = list(GUARANTORS)
    routes['exclude'] = list(EXCLUDE)
    probs = schema.check_entry(schema.load_schema('mech_rule'), row)
    if probs:
        reason = '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)
        return {'entries': [], 'src': {}, 'unresolved': [{'kind': 'mech_rule', 'id': 'default', 'class': 'schema', 'hold': True, 'reason': reason}]}
    with open(os.path.join(ROOT, *MECH_DOC.split('/')), encoding='utf-8') as f:
        line = next((i for i, t in enumerate(f, 1) if t.startswith('- **備援路線的清單**')), 1)
    src = {'doc': MECH_DOC, 'section': '14.2「備援路線的清單」；其餘欄位照 engine/data/rules/mech_rules.json', 'line': line}
    return {'entries': [row], 'src': {'default': src}, 'unresolved': []}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='基本世界包要蓋掉的規則列')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    for kind, ticket, what, r in (('deep_rule', 'IMP-19', 'mirror_foe 陣列', convert()), ('mech_rule', 'mech-shops', '備援路線的清單', convert_mech())):
        batch = {'tool': TOOL, 'ticket': ticket, 'count': len(r['entries'])}
        pack.write_kind(a.out, kind, r['entries'], r['src'], batch)
        with open(os.path.join(a.out, f'{kind}.unresolved.json'), 'w', encoding='utf-8') as f:
            f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
        print(f'{kind}：{len(r["entries"])} 列（{what}）；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""基本世界包要蓋掉的規則列（IMP-19；M7-engine-A 第「轉換器與介面要接的」）。

目前只有一列：`deep_rule` 的 `terrain.mirror_foe` 寫成陣列 `["en_deep_reflection", "en_deep_reflection", "en_deep_reflection_v"]`
（和 `grade_by_depth` 的 `[4, 4, 5]` 對齊；兩隻倒影都在敵人轉換的輸出裡）。引擎資料 `deep_rules.json` 維持字串，所以這裡讀引擎現有的那一列、
只換 `mirror_foe`，其餘一個字不動（蓋掉的是整列，不是合併）。

輸出 out/deep_rule.json＋src；build_slice_a.py 把它合進切片 A 的包（倒影兩隻敵人在同一包裡，引用才查得到）。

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


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='基本世界包要蓋掉的規則列')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'ticket': 'IMP-19', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'deep_rule', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'deep_rule.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    print(f'deep_rule：{len(r["entries"])} 列（mirror_foe 陣列）；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

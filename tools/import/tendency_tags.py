#!/usr/bin/env python3
"""傾向標籤 → `tendency_tag`（IMP-19，AUDIT-sliceC AT5）。

設計書只給了一個標籤的 id（DOWNTIME 4.1a 的 `tg_voyeur`）；字典 dict/tendency_tags.json 放它，其餘標籤 id 沒定不編。
輸出 out/tendency_tag.json＋src；build_slice_a.py 把它合進切片 A 的包。

用法：python3 -I tools/import/tendency_tags.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack, schema  # noqa: E402

TOOL = 'tools/import/tendency_tags.py'


def convert() -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'tendency_tags.json'), encoding='utf-8'))
    entries, src, unresolved = [], {}, []
    for e in d['entries']:
        row = {'id': e['id'], 'name': e['name'], 'axis': e['axis']}
        probs = schema.check_entry(schema.load_schema('tendency_tag'), row)
        if probs:
            unresolved.append({'kind': 'tendency_tag', 'id': e['id'], 'class': 'schema', 'hold': True, 'reason': '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)})
            continue
        entries.append(row)
        src[e['id']] = e['src']
    unresolved.append({'kind': 'tendency_tag', 'id': None, 'class': 'not-defined', 'hold': False, 'reason': d['_meta']['not_defined']})
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='傾向標籤 → tendency_tag')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'dict': 'tools/import/dict/tendency_tags.json', 'ticket': 'IMP-19', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'tendency_tag', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'tendency_tag.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    print(f'tendency_tag：{len(r["entries"])} 筆；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

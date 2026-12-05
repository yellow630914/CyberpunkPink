#!/usr/bin/env python3
"""FACTIONS 第 1 節名單 → `faction`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

引擎的 `faction` 只有四欄：id、name、short、class（欄位表 engine/data/schemas/faction.json）。

- id、name、class：FACTIONS 1 的名單表（`id`、`勢力`、`類`）。類：企業→corp、街頭→street、公家→public
  （dict/factions.json 的 class_note：對照是 IMP-7 定的，要抽看）。
- short：名單表的「簡稱」欄（DOC-L-fields L1；29 列都有）。簡稱是（待補）或空的，整筆不進包、unresolved 標「設計書待補」，不用全名湊。
- FACTIONS 第 9 節樣本的 kind、major、patron、branch、turf、favor_*、hostility_*、relations……欄位表沒有，不轉（D3：先當世界書）；
  計進 unresolved 的 `unmapped_design_fields`（每一個欄位名一行，不逐筆列）。

不審核、不改寫：名字照原文。
用法：python3 -I tools/import/factions.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, pending, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/world/FACTIONS.md'
TOOL = 'tools/import/factions.py'
BATCH = 3   # import-plan 第 3 步（切片 A）
CLASS = {'企業': 'corp', '街頭': 'street', '公家': 'public'}


def _strip_id(s: str) -> str:
    return s.strip().strip('`')


def convert(doc_path: str | None = None) -> dict:
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    unresolved: list[dict] = []
    roster = next((h for h in hs if h.level == 2 and h.text.startswith('1. 名單')), None)
    if roster is None:
        raise SystemExit('FACTIONS 找不到「1. 名單」')
    tb = [t for t in md.tables(doc, roster.line, roster.end, hs) if t.header[:2] == ['id', '勢力'] and '類' in t.header]
    if not tb:
        raise SystemExit('FACTIONS 1 找不到名單表')
    rows = [r for r in tb[0].rows if r.ok]
    entries: list[dict] = []
    src: dict = {}
    for r in rows:
        fid = _strip_id(r.by['id'])
        cls_word = r.by['類'].strip()
        name = md.strip_md(r.by['勢力'])
        if cls_word not in CLASS:
            unresolved.append({'kind': 'faction', 'id': fid, 'class': 'dict-miss', 'line': r.line, 'text': cls_word, 'reason': f'「類」{cls_word} 不在 企業／街頭／公家'})
            continue
        short = md.strip_md(r.by['簡稱']).strip() if '簡稱' in r.by else ''
        if not short or pending.is_pending(short):
            # 簡稱必填：設計書待補就整筆不進包（不用全名湊）
            unresolved.append({'kind': 'faction', 'id': fid, 'class': 'design-pending', 'hold': True, 'line': r.line, 'text': name,
                               'reason': '設計書待補：FACTIONS 1 名單的「簡稱」欄是空的或（待補）；short 必填，這一筆不進包'})
            continue
        entries.append({'id': fid, 'name': name, 'short': short, 'class': CLASS[cls_word]})
        src[fid] = {'doc': DOC, 'section': '1. 名單', 'line': r.line}
    # 第 9 節樣本裡欄位表沒有的欄位（只列欄位名，一次）
    for f in md.fences(doc, 1):
        if f.value and isinstance(f.value, dict) and isinstance(f.value.get('factions'), list):
            keys = sorted({k for x in f.value['factions'] for k in x} - {'id', 'name'})
            unresolved.append({'kind': 'faction', 'id': '*', 'class': 'field-mismatch', 'hold': False, 'line': f.line,
                               'text': '、'.join(keys), 'reason': 'FACTIONS 9 樣本的這些欄位 faction 欄位表沒有（D3：先當世界書，不轉）；另 `relations[]` 也沒有種類'})
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'doc_rows': len(rows)}


def validate(r: dict) -> dict:
    table = schema.load_schema('faction')
    ok, rejected = [], {}
    for e in r['entries']:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    return {'entries': ok, 'src': {i: s for i, s in r['src'].items() if i not in rejected}, 'rejected': rejected}


def doc_ids(root: str = ROOT) -> dict:
    r = convert(os.path.join(root, DOC))
    return {e['id']: {'line': r['src'][e['id']]['line'], 'title': e['name']} for e in r['entries']}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='FACTIONS 名單 → faction')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    v = validate(r)
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'faction', v['entries'], v['src'], batch)
    with open(os.path.join(a.out, 'faction.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': v['rejected']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'faction：寫出 {len(v["entries"])} 筆（名單 {r["doc_rows"]} 列；沒過欄位表 {len(v["rejected"])}；unresolved {len(r["unresolved"])}）→ {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

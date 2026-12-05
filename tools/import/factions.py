#!/usr/bin/env python3
"""FACTIONS 第 1 節名單 → `faction`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

引擎的 `faction` 只有四欄：id、name、short、class（欄位表 engine/data/schemas/faction.json）。

- id、name、class：FACTIONS 1 的名單表（`id`、`勢力`、`類`）。類：企業→corp、街頭→street、公家→public
  （dict/factions.json 的 class_note：對照是 IMP-7 定的，要抽看）。
- short：設計書沒有「短名」的定義。取 FACTIONS 3.1（企業 12 家）與 3.2（街頭 15 個）關係矩陣的欄標題（同一份文件，名單的同一個順序）。
  市警與鎮溺隊不在這兩張矩陣裡，沒有簡稱：照名單的全名，記進 unresolved（ambiguous），等使用者決定（L1）。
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

from lib import md, pack, schema  # noqa: E402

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
    tb = [t for t in md.tables(doc, roster.line, roster.end, hs) if t.header[:3] == ['id', '勢力', '類']]
    if not tb:
        raise SystemExit('FACTIONS 1 找不到名單表')
    rows = [r for r in tb[0].rows if r.ok]
    # 矩陣欄標題（短名）：3.1 企業、3.2 街頭。順序同名單。
    heads: dict[str, list[str]] = {}
    for h in hs:
        if h.level == 3 and h.text.startswith('3.1 '):
            heads['企業'] = _matrix_header(doc, hs, h)
        if h.level == 3 and h.text.startswith('3.2 '):
            heads['街頭'] = _matrix_header(doc, hs, h)
    entries: list[dict] = []
    src: dict = {}
    seen = {'企業': 0, '街頭': 0}
    for r in rows:
        fid = _strip_id(r.by['id'])
        cls_word = r.by['類'].strip()
        name = md.strip_md(r.by['勢力'])
        if cls_word not in CLASS:
            unresolved.append({'kind': 'faction', 'id': fid, 'class': 'dict-miss', 'line': r.line, 'text': cls_word, 'reason': f'「類」{cls_word} 不在 企業／街頭／公家'})
            continue
        short = None
        if cls_word in heads:
            i = seen[cls_word]
            seen[cls_word] += 1
            if i < len(heads[cls_word]):
                short = heads[cls_word][i]
        if short is None:
            short = name
            unresolved.append({'kind': 'faction', 'id': fid, 'class': 'ambiguous', 'hold': False, 'line': r.line, 'text': name,
                               'reason': '設計書沒有這個勢力的簡稱（不在 3.1／3.2 的矩陣標題裡）；short 先照全名（L1）'})
        entries.append({'id': fid, 'name': name, 'short': short, 'class': CLASS[cls_word]})
        src[fid] = {'doc': DOC, 'section': '1. 名單', 'line': r.line}
    # 第 9 節樣本裡欄位表沒有的欄位（只列欄位名，一次）
    for f in md.fences(doc, 1):
        if f.value and isinstance(f.value, dict) and isinstance(f.value.get('factions'), list):
            keys = sorted({k for x in f.value['factions'] for k in x} - {'id', 'name'})
            unresolved.append({'kind': 'faction', 'id': '*', 'class': 'field-mismatch', 'hold': False, 'line': f.line,
                               'text': '、'.join(keys), 'reason': 'FACTIONS 9 樣本的這些欄位 faction 欄位表沒有（D3：先當世界書，不轉）；另 `relations[]` 也沒有種類'})
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'doc_rows': len(rows)}


def _matrix_header(doc: md.Doc, hs: list, h) -> list[str]:
    for t in md.tables(doc, h.line, h.end, hs):
        if t.header and t.header[0] == '':
            return [c for c in t.header[1:]]
    return []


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

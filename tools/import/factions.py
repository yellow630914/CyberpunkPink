#!/usr/bin/env python3
"""FACTIONS 第 1 節名單 → `faction`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

引擎的 `faction` 只有四欄：id、name、short、class（欄位表 engine/data/schemas/faction.json）。

- id、name、class：FACTIONS 1 的名單表（`id`、`勢力`、`類`）。類：企業→corp、街頭→street、公家→public
  （dict/factions.json 的 class_note：對照是 IMP-7 定的，要抽看）。
- short：DATA 1.1 節勢力表的「短名」（介面平常的叫法：萬華鏡、伊甸園、天使急救；v0.1.7 F19）。那張表沒有的勢力用名單表的「簡稱」欄（關係矩陣的欄列標題）。
  簡稱是（待補）或空的，整筆不進包、unresolved 標「設計書待補」，不用全名湊。
- FACTIONS 第 9 節樣本的 kind、major、patron、branch、turf、favor_*、hostility_*、relations……欄位表沒有，不轉（D3：先當世界書）；
  計進 unresolved 的 `unmapped_design_fields`（每一個欄位名一行，不逐筆列）。

不審核、不改寫：名字照原文。
用法：python3 -I tools/import/factions.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, pending, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/world/FACTIONS.md'
SHORT_DOC = 'docs/systems/DATA.md'
TOOL = 'tools/import/factions.py'
BATCH = 3   # import-plan 第 3 步（切片 A）
CLASS = {'企業': 'corp', '街頭': 'street', '公家': 'public'}


def _strip_id(s: str) -> str:
    return s.strip().strip('`')


def short_names() -> dict:
    """DATA 的勢力表（id、全名、短名、類）→ { 勢力 id: 短名 }。"""
    doc = md.load(os.path.join(ROOT, SHORT_DOC))
    hs = md.headings(doc)
    out = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if t.header[:3] == ['id', '全名', '短名']:
            out.update({_strip_id(r.by['id']): md.strip_md(r.by['短名']).strip() for r in t.rows if r.ok})
    if not out:
        raise SystemExit('DATA 找不到勢力表（id、全名、短名、類）')
    return out


def _json_after(text: str, lead: str):
    m = re.search(re.escape(lead) + r'.*?`(\{[^`]*\})`', text)
    if not m:
        return None
    try:
        return json.loads(m.group(1))
    except ValueError:
        return None


def apply_hostility_mult(doc, entries: list, src: dict, unresolved: list) -> int:
    """勢力的 `hostility_mult`（區 id → 倍率）。來源兩處，合併：
    ① 第 9 節樣本裡寫了 `hostility_mult` 的勢力（原樣）；
    ② 「區的倍率分勢力」下一條「6.2 節的三條這樣寫」的規則：「舊港的企業與市警各自寫 {…}」＝類別 corp 與 `police` 每一筆；「伊甸園與蜜糖會各自寫 {…}」＝ eden、honey。
    兩處對同一個區不同值時取樣本（記下來）。回寫了幾筆。"""
    by_id = {e['id']: e for e in entries}
    mult: dict[str, dict] = {}
    line_of = {}
    for f in md.fences(doc, 1):
        if f.value and isinstance(f.value, dict) and isinstance(f.value.get('factions'), list):
            for x in f.value['factions']:
                if x.get('id') in by_id and isinstance(x.get('hostility_mult'), dict):
                    mult.setdefault(x['id'], {}).update(x['hostility_mult'])
                    line_of[x['id']] = f.line
    rule = next((l for _, l in doc.span(1, len(doc.lines) + 1) if '舊港的企業與市警各自寫' in l), '')
    r1 = _json_after(rule, '舊港的企業與市警各自寫')
    r2 = _json_after(rule, '伊甸園與蜜糖會各自寫')
    ids1 = [e['id'] for e in entries if e['class'] == 'corp'] + (['police'] if 'police' in by_id else [])
    ids2 = [i for i in ('eden', 'honey') if i in by_id]
    for ids, r in ((ids1, r1), (ids2, r2)):
        if not r:
            continue
        for i in ids:
            for zone, v in r.items():
                cur = mult.setdefault(i, {})
                if zone in cur and cur[zone] != v:
                    unresolved.append({'kind': 'faction', 'id': i, 'class': 'ambiguous', 'hold': False, 'line': 0, 'text': f'{zone}: {cur[zone]} ≠ {v}', 'reason': 'hostility_mult 的樣本與規則句對同一個區寫了不同的值；取樣本的'})
                else:
                    cur.setdefault(zone, v)
    if not r1 or not r2:
        unresolved.append({'kind': 'faction', 'id': '*', 'class': 'field-mismatch', 'hold': False, 'line': 0, 'text': '區的倍率分勢力', 'reason': 'FACTIONS 第 9 節「6.2 節的三條這樣寫」那一條讀不出 hostility_mult 的規則句；只轉樣本寫了的勢力'})
    n = 0
    for i, m in mult.items():
        if m:
            by_id[i]['hostility_mult'] = m
            src[i]['hostility_mult'] = {'doc': DOC, 'section': '9. 資料的樣子（樣本與「區的倍率分勢力」）', 'line': line_of.get(i, 0)}
            n += 1
    return n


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
    names = short_names()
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
        entries.append({'id': fid, 'name': name, 'short': names.get(fid) or short, 'class': CLASS[cls_word]})
        src[fid] = {'doc': DOC, 'section': '1. 名單', 'line': r.line}
    # IMP-18：hostility_mult（M7-engine-followups-5 GP7；FACTIONS 第 9 節樣本與「區的倍率分勢力」那一條）。
    # 引擎多讀 faction.hostility_mult（欄位表沒有，和 faction.bribe 一樣）；區的在 district_hostility（沒有區的轉換器，另寫一個檔）。
    hm_src = apply_hostility_mult(doc, entries, src, unresolved)
    district_hm = {}
    # 第 9 節樣本裡欄位表沒有的欄位（只列欄位名，一次）
    for f in md.fences(doc, 1):
        if f.value and isinstance(f.value, dict) and isinstance(f.value.get('districts'), list):
            for d in f.value['districts']:
                if d.get('id') and isinstance(d.get('hostility_mult'), dict):
                    district_hm[d['id']] = {'hostility_mult': d['hostility_mult'], 'doc': DOC, 'section': '9. 資料的樣子', 'line': f.line}
        if f.value and isinstance(f.value, dict) and isinstance(f.value.get('factions'), list):
            keys = sorted({k for x in f.value['factions'] for k in x} - {'id', 'name', 'hostility_mult'})
            unresolved.append({'kind': 'faction', 'id': '*', 'class': 'field-mismatch', 'hold': False, 'line': f.line,
                               'text': '、'.join(keys), 'reason': 'FACTIONS 9 樣本的這些欄位 faction 欄位表沒有（D3：先當世界書，不轉）；另 `relations[]` 也沒有種類'})
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'doc_rows': len(rows), 'district_hostility': district_hm}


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
    with open(os.path.join(a.out, 'district_hostility.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '區的 hostility_mult（FACTIONS 第 9 節樣本）。現在沒有區的轉換器（街區版面之後），所以不進包；轉區時併進 district 的資料。', 'districts': r['district_hostility']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    with open(os.path.join(a.out, 'faction.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': v['rejected']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'faction：寫出 {len(v["entries"])} 筆（名單 {r["doc_rows"]} 列；沒過欄位表 {len(v["rejected"])}；unresolved {len(r["unresolved"])}）→ {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

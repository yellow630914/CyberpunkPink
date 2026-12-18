#!/usr/bin/env python3
"""調校 → `tuning`（DATA-1，M7-engine-H GH-13）。

LEWD_SYSTEM 第 4 節的七個調校（加上原型版：IMP-29 的靜水 `tn_still_water_proto`、IMP-35 的渴求、冰后、忠犬、聚光四份 `tn_*_proto`，出處 QUESTS，寫在 dict）：id、名字、正面與反面的文字讀自表格（id 欄是 BN17 加的）；
能寫成資料的機制（flags、effects）放 dict/tuning_effects.json，每一項註明出處；寫不出來的（表上沒有數字、引擎沒有對應）
記進 unresolved（class engine-gap、hold false：這一筆照樣進包，缺的部分列出來）。
輸出 out/tuning.json＋src、out/tuning.unresolved.json、out/tuning.pack.json（給 `npm run check-pack -- --fill-legacy` 用）。

用法：python3 -I tools/import/tuning.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)

from lib import md, pack, schema  # noqa: E402

TOOL = 'tools/import/tuning.py'
DOC = 'docs/systems/LEWD_SYSTEM.md'
SECTION = '4. 調校'


def _rows(doc_path: str | None = None) -> list[dict]:
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    sec = next((h for h in hs if h.level == 2 and h.text.strip().startswith(SECTION)), None)
    if sec is None:
        return []
    out = []
    for t in md.tables(doc, sec.line, sec.end or len(doc.lines), hs):
        if not t.header or t.header[0] != '調校' or 'id' not in t.header:
            continue
        for r in t.rows:
            if not r.ok:
                continue
            c = {k: md.strip_md(v).strip() for k, v in r.by.items()}
            out.append({'id': c['id'].strip('`').strip(), 'name': c['調校'], 'pos': c['正'], 'neg': c['反'], 'seller': c['誰在賣'], 'line': r.line})
    return out


def _mech_extra(e: dict, m: dict) -> None:
    """M7-tuning-engine 下游 A：dict 有寫 `target`（person｜ally）與 `cons`（反面的被動效果，非空陣列）才照抄；沒寫不出現。"""
    if m.get('target'):
        e['target'] = m['target']
    if m.get('cons'):
        e['cons'] = json.loads(json.dumps(m['cons']))


def convert(doc_path: str | None = None) -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'tuning_effects.json'), encoding='utf-8'))
    mech = d['entries']
    entries, src, unresolved = [], {}, []
    seen = set()
    for r in _rows(doc_path):
        tid = r['id']
        seen.add(tid)
        m = mech.get(tid)
        if m is None:
            unresolved.append({'kind': 'tuning', 'id': tid, 'class': 'dict-miss', 'hold': True, 'line': r['line'], 'text': r['name'], 'reason': 'dict/tuning_effects.json 沒有這一筆的機制'})
            continue
        e: dict = {'id': tid, 'name': r['name'], 'desc': f'正：{r["pos"]}。反：{r["neg"]}。', 'effects': json.loads(json.dumps(m['effects']))}
        if m['flags']:
            e['flags'] = list(m['flags'])
        _mech_extra(e, m)
        probs = schema.check_entry(schema.load_schema('tuning'), e)
        if probs:
            unresolved.append({'kind': 'tuning', 'id': tid, 'class': 'schema', 'hold': True, 'line': r['line'], 'text': r['name'], 'reason': '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)})
            continue
        for g in m['gaps']:
            unresolved.append({'kind': 'tuning', 'id': tid, 'class': 'engine-gap', 'hold': False, 'line': r['line'], 'text': r['name'], 'reason': g})
        for g in m.get('approx', []):   # 0km-W11：牆內版也可以有近似（忠犬「死了或背叛」）
            unresolved.append({'kind': 'tuning', 'id': tid, 'class': 'approx', 'hold': False, 'line': r['line'], 'text': r['name'], 'reason': g})
        entries.append(e)
        basis = m.get('basis')
        src[tid] = {'doc': DOC, 'section': f'{SECTION} / {r["name"]}（賣家：{r["seller"]}）', 'line': r['line'],
                    **({'mechanics': d['_meta']['sources'][basis]} if basis else {})}
    for tid, m in mech.items():
        if tid not in seen and m.get('name') and m.get('desc'):   # 原型版（IMP-29，DOC-DATA-1 E12）：LEWD 第 4 節的表只有七列，原型版的名字與說明寫在 dict，出處是 QUESTS
            e = {'id': tid, 'name': m['name'], 'desc': m['desc'], 'effects': json.loads(json.dumps(m['effects']))}
            if m['flags']:
                e['flags'] = list(m['flags'])
            _mech_extra(e, m)
            probs = schema.check_entry(schema.load_schema('tuning'), e)
            if probs:
                unresolved.append({'kind': 'tuning', 'id': tid, 'class': 'schema', 'hold': True, 'line': m.get('line', 0), 'text': m['name'], 'reason': '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)})
                continue
            for g in m['gaps']:
                unresolved.append({'kind': 'tuning', 'id': tid, 'class': 'engine-gap', 'hold': False, 'line': m.get('line', 0), 'text': m['name'], 'reason': g})
            for g in m.get('approx', []):   # IMP-35：寫得出近似的，記成 approx（不是缺口）
                unresolved.append({'kind': 'tuning', 'id': tid, 'class': 'approx', 'hold': False, 'line': m.get('line', 0), 'text': m['name'], 'reason': g})
            entries.append(e)
            seen.add(tid)
            src[tid] = {'doc': m['doc'], 'section': m['section'], 'line': m.get('line', 0), 'mechanics': d['_meta']['sources'][m['basis']]}
    for tid in mech:
        if tid not in seen:
            unresolved.append({'kind': 'tuning', 'id': tid, 'class': 'stale', 'hold': False, 'line': 0, 'text': tid, 'reason': 'dict 有、設計書第 4 節的表沒有'})
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def build_pack(out: str, entries: list) -> str:
    path = os.path.join(out, 'tuning.pack.json')
    pack.write_pack(path, pack.new_pack('base', '基本世界（調校，機械轉換）', 1, 'base', {'tuning': entries}, adult=True))
    return path


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='調校 → tuning')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'dict': 'tools/import/dict/tuning_effects.json', 'ticket': 'DATA-1', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'tuning', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'tuning.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    build_pack(a.out, r['entries'])
    held = [u for u in r['unresolved'] if u['hold']]
    print(f'tuning：{len(r["entries"])} 筆；unresolved {len(r["unresolved"])} 條（hold {len(held)}）→ {a.out}')
    return 1 if held else 0


if __name__ == '__main__':
    sys.exit(main())

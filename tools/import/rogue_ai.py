#!/usr/bin/env python3
"""流竄 AI → `rogue_ai`（IMP-33；資料表來自 DOC-AI-1）。

出處：docs/content/LURE_EVENTS.md「流竄 AI 資料表（`rogue_ai`）」（表前有每一欄的說明，欄位順序固定、一列一個 AI、41 列）。
照 IMP-26B／DOC-AI-1 的總指揮審定：
- 扮相軸（axis = costume）的列不寫 `tag`（風格 id 不是 tendency_tag；DOC-AI-1 問題 1 選 a）；
- 寫「文件沒寫」的選填格不寫；必填格（name、filter、lore 四格）寫「文件沒寫」的整列 hold，不進包；
- `whisper` 整欄略過（41 列都是「文件沒寫」）。
輸出 out/rogue_ai.json＋src、out/rogue_ai.unresolved.json；build_all.py 的總包會併進去。

用法：python3 -I tools/import/rogue_ai.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)

from lib import md, pack, schema  # noqa: E402

TOOL = 'tools/import/rogue_ai.py'
DOC = 'docs/content/LURE_EVENTS.md'
SECTION = '流竄 AI 資料表（rogue_ai）'
HEADER = ['id', 'name', 'axis', 'tag', 'filter', 'lore.origin', 'lore.want', 'lore.ties', 'lore.home', 'kiss', 'whisper', '出處']
MISSING = '文件沒寫'
COSTUME = 'costume'


def _cell(s: str) -> str:
    return md.strip_md(s).strip().strip('`').strip()


def rows(doc_path: str | None = None) -> list[dict]:
    """表的每一列：{ line, by: {欄: 值}, problems }。表頭的欄位順序不對就丟 ValueError（欄位順序固定，不猜）。"""
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    out = []
    for t in md.tables(doc, 1, len(doc.lines), hs):
        names = [_cell(h) for h in t.header]
        if not names or names[0] != 'id' or 'lore.origin' not in names:
            continue
        if names != HEADER:
            raise ValueError(f'{DOC}:{t.line} 流竄 AI 表的欄位順序和約定不同：{names}')
        for r in t.rows:
            if not r.ok:
                out.append({'line': r.line, 'by': {}, 'problem': f'欄數 {len(r.cells)}，表頭 {len(names)}'})
                continue
            out.append({'line': r.line, 'by': dict(zip(HEADER, (_cell(c) for c in r.cells))), 'problem': ''})
    return out


def convert(doc_path: str | None = None) -> dict:
    sch = schema.load_schema('rogue_ai')
    entries, src, unresolved = [], {}, []
    omitted_tags, seen = [], set()
    for r in rows(doc_path):
        b, line = r['by'], r['line']
        if r['problem']:
            unresolved.append({'kind': 'rogue_ai', 'id': '', 'class': 'table-shape', 'hold': True, 'line': line, 'reason': r['problem']})
            continue
        rid = b['id']
        seen.add(rid)
        lore = {k: b[f'lore.{k}'] for k in ('origin', 'want', 'ties', 'home')}
        miss_req = [k for k in ('name', 'filter') if b[k] == MISSING] + [f'lore.{k}' for k, v in lore.items() if v == MISSING]
        if miss_req:
            unresolved.append({'kind': 'rogue_ai', 'id': rid, 'class': 'missing-required', 'hold': True, 'line': line, 'text': b['name'],
                               'reason': f'必填格寫「{MISSING}」：{"、".join(miss_req)}（欄位表要求這幾格，不猜、不放占位；等設計書補，或由潤色單補後重轉）'})
            continue
        e: dict = {'id': rid, 'name': b['name']}
        if b['axis'] and b['axis'] != MISSING:
            e['axis'] = b['axis']
        if b['tag'] and b['tag'] != MISSING:
            if b['axis'] == COSTUME:
                omitted_tags.append(f'{rid}（{b["tag"]}）')   # 扮相軸不寫 tag（DOC-AI-1 問題 1）
            else:
                e['tag'] = b['tag']
        e['filter'] = b['filter']
        e['lore'] = lore
        if b['kiss'] and b['kiss'] != MISSING:
            e['kiss'] = b['kiss']
        # whisper 整欄略過
        probs = schema.check_entry(sch, e)
        if probs:
            unresolved.append({'kind': 'rogue_ai', 'id': rid, 'class': 'schema', 'hold': True, 'line': line, 'text': b['name'], 'reason': '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)})
            continue
        entries.append(e)
        src[rid] = {'doc': DOC, 'section': f'{SECTION} / {rid}', 'line': line, 'basis': b['出處']}
    if omitted_tags:
        unresolved.append({'kind': 'rogue_ai', 'id': '*', 'class': 'tag-omitted', 'hold': False, 'line': 0,
                           'reason': f'扮相軸 {len(omitted_tags)} 列不寫 tag（風格 id 不是 tendency_tag；DOC-AI-1 問題 1、總指揮審定）：' + '、'.join(omitted_tags)})
    unresolved.append({'kind': 'rogue_ai', 'id': '*', 'class': 'column-skipped', 'hold': False, 'line': 0,
                       'reason': 'whisper 整欄略過（表上 41 列都是「文件沒寫」；欄位選填；DOC-AI-1 問題 6）'})
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'seen': sorted(seen)}


def doc_ids(root: str = ROOT) -> dict:
    """文件這一邊的 id（含 hold 的），給 lib/coverage.py。"""
    return {r['by']['id']: {'line': r['line'], 'title': r['by']['name']} for r in rows(os.path.join(root, DOC)) if r['by']}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='流竄 AI → rogue_ai')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    batch = {'tool': TOOL, 'source': DOC, 'ticket': 'IMP-33', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'rogue_ai', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'rogue_ai.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    held = [u for u in r['unresolved'] if u['hold']]
    print(f'rogue_ai：{len(r["entries"])} 筆；unresolved {len(r["unresolved"])} 條（hold {len(held)}）→ {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""SITES 第 16 節「設施總表」 → `facility_type`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

表（16.1～16.4）每一列一種設施：設施（粗體名字＋括號裡的店名）、功能、出現在哪些區、營業時段、出處。

- id：設計書沒有 id 欄。取 dict/facility.json 的「設施名→id」（引擎暫定資料名稱完全相同的那一筆；L2）。
- name：粗體的設施名（括號裡的店名不進 name）。
- functions：「功能」欄的詞照 dict/facility.json 的 functions 對到 DATA 12 的代碼（買 buy、賣 sell、打工 work、休息 rest、治療 heal、
  改造 modify、學 train、情報 info、委託 job_board、交通 travel、潛入內海 dive）；沒有代碼的詞（修護甲、代工、娛樂、戰鬥、下注……）不轉，逐一列進 unresolved。
- 不轉：營業時段（`hours`）、出現在哪些區（`districts`）、`shop`、`jobs`、`train` 課程（SITES 16 是文字敘述，沒有六個時段的 id 對照；引擎暫定資料同樣沒轉）。
  這幾欄一次記一行 unresolved（field-skipped），不逐筆列。
- 括號裡寫 ⚠ 暫定的（二手車行、載具改裝）照轉，名字照原文。

用法：python3 -I tools/import/facility.py [--out DIR]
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
DOC = 'docs/world/SITES.md'
TOOL = 'tools/import/facility.py'
BATCH = 3


def load_dict() -> dict:
    with open(os.path.join(HERE, 'dict', 'facility.json'), encoding='utf-8') as f:
        return json.load(f)


def split_top(s: str, seps: str) -> list[str]:
    """以 seps 裡的字元切，括號（全形與半形）裡面的不切。"""
    out, cur, depth = [], '', 0
    for ch in s:
        if ch in '（(':
            depth += 1
        elif ch in '）)':
            depth = max(0, depth - 1)
        if depth == 0 and ch in seps:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [x.strip() for x in out if x.strip()]


def head_word(part: str) -> str:
    return re.sub(r'[（(].*$', '', part).strip()


def functions_of(cell: str, fmap: dict, prefix: dict | None = None) -> tuple[list[str], list[str]]:
    """回 (代碼清單（照原文順序、去重）, 沒有代碼的詞)。"""
    codes: list[str] = []
    miss: list[str] = []
    for part in split_top(md.strip_md(cell), '；;'):
        for tok in split_top(part, '、'):
            w = head_word(tok)
            if not w:
                continue
            c = fmap.get(w)
            if c is None and prefix:
                c = next((v for k, v in prefix.items() if w.startswith(k)), None)
            if c is None:
                miss.append(w)
            elif c not in codes:
                codes.append(c)
    return codes, miss


def convert(doc_path: str | None = None) -> dict:
    D = load_dict()
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    sec = next(h for h in hs if h.level == 2 and h.text.startswith('16. 設施總表'))
    entries, src, unresolved, doc_ids = [], {}, [], []
    for t in md.tables(doc, sec.line, sec.end, hs):
        if t.header[:2] != ['設施', '功能']:
            continue
        sub = t.section.text if t.section else ''
        for r in t.rows:
            if not r.ok:
                unresolved.append({'kind': 'facility_type', 'id': None, 'class': 'field-mismatch', 'line': r.line, 'text': r.cells[0] if r.cells else '', 'reason': '欄數和表頭不同'})
                continue
            name = re.sub(r'（.*$', '', md.strip_md(r.by['設施'])).strip()
            ent = D['names'].get(name)
            if ent is None:
                unresolved.append({'kind': 'facility_type', 'id': None, 'class': 'dict-miss', 'line': r.line, 'text': name,
                                   'reason': '設施名不在 dict/facility.json（沒有 id）；這一筆不轉（L2）'})
                continue
            fid = ent['id']
            doc_ids.append(fid)
            codes, miss = functions_of(r.by['功能'], D['functions'], D.get('prefix'))
            for w in miss:
                unresolved.append({'kind': 'facility_type', 'id': fid, 'class': 'dict-miss', 'hold': False, 'line': r.line, 'text': w,
                                   'reason': '功能欄的詞沒有 functions 代碼，這個詞不轉'})
            e = {'id': fid, 'name': name, 'functions': codes}
            entries.append(e)
            src[fid] = {'doc': DOC, 'section': f'16. 設施總表 / {sub} / {name}', 'line': r.line}
    unresolved.append({'kind': 'facility_type', 'id': '*', 'class': 'field-skipped', 'hold': False, 'line': sec.line,
                       'text': '營業時段、出現在哪些區、出處',
                       'reason': 'SITES 16 的這幾欄是文字敘述，沒有對到 `hours`（六個時段 id）、`districts`、`shop`、`jobs`、`train` 的字典；這一批不轉（引擎暫定資料也沒轉）'})
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'doc_ids': doc_ids}


def validate(r: dict) -> dict:
    table = schema.load_schema('facility_type')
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
    ap = argparse.ArgumentParser(description='SITES 16 → facility_type')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    v = validate(r)
    n_miss = sum(1 for u in r['unresolved'] if u['class'] == 'dict-miss')
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'facility_type', v['entries'], v['src'], batch)
    with open(os.path.join(a.out, 'facility_type.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': v['rejected']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'facility_type：寫出 {len(v["entries"])} 筆（沒過欄位表 {len(v["rejected"])}；功能詞沒有代碼 {n_miss} 個；unresolved {len(r["unresolved"])}）→ {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

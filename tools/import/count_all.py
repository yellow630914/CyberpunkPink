#!/usr/bin/env python3
"""計數表（IMP-26B）：每個種類「設計書件數｜進包｜放著｜hold 條數（照原因分類）」。讀 out/ 與 lib/coverage.py。
設計書件數：有對帳來源的種類取文件這一邊的 id 數；其餘取「進包＋轉換器報告放著的 id（rejected、hold 的 unresolved）」（標 *）。
用法：python3 -I tools/import/count_all.py
"""
from __future__ import annotations

import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import coverage  # noqa: E402
import legacy_copy  # noqa: E402

OUT = os.path.join(HERE, 'out')


def main() -> int:
    allp = json.load(open(os.path.join(OUT, 'all.pack.json'), encoding='utf-8'))['content']
    kinds = sorted(set(allp) | set(coverage.DOC_SOURCES))
    print('| 種類 | 設計書 | 進包 | 放著 | hold 條數（原因） |\n|---|---|---|---|---|')
    tot = [0, 0, 0]
    for k in kinds:
        n = len(allp.get(k, []))
        un, rej = [], {}
        p = os.path.join(OUT, k + '.unresolved.json')
        if os.path.exists(p):
            d = json.load(open(p, encoding='utf-8'))
            un = d.get('unresolved', []) if isinstance(d, dict) else []
            rej = d.get('rejected', {}) if isinstance(d, dict) else {}
        holds = [u for u in un if isinstance(u, dict) and u.get('hold')]
        cls = collections.Counter(str(u.get('class') or u.get('cls')) for u in holds)
        if k in legacy_copy.KINDS:
            doc, mark = n, '†'  # IMP-39：engine/data 原樣複製，沒有設計書這一邊的對帳
        elif k in coverage.DOC_SOURCES:
            doc = len(coverage.doc_ids(k))
            mark = ''
        else:
            ids = {u.get('id') for u in holds if u.get('id') not in (None, '*')} | set(rej)
            doc = n + len(ids - {e['id'] for e in allp.get(k, [])})
            mark = '*'
        held = max(doc - n, 0)
        tot[0] += doc; tot[1] += n; tot[2] += held
        print(f'| {k} | {doc}{mark} | {n} | {held} | {sum(cls.values())}' + (f'（{"、".join(f"{c} {v}" for c, v in cls.most_common())}）' if cls else '') + ' |')
    print(f'| 合計 | {tot[0]} | {tot[1]} | {tot[2]} | |')
    # IMP-42：legacy_copy --picks 只補指定 id 的種類，「進包」裡有幾筆是從 engine/data 補的（設計書這一邊沒有對帳）
    for k in legacy_copy.PICKS:
        sp = os.path.join(OUT, k + '.src.json')
        if os.path.exists(sp):
            s = json.load(open(sp, encoding='utf-8'))
            m = sum(1 for i, v in s.items() if i != '_batch' and str(v.get('doc', '')).startswith('engine/data/'))
            print(f'\n† {k}：進包裡有 {m} 筆是 legacy_copy --picks 從 engine/data 補的（暫定）')
    return 0


if __name__ == '__main__':
    sys.exit(main())

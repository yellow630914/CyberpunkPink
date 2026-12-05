#!/usr/bin/env python3
"""DISTRICTS 1.2.1「公共交通」 → `transit_line`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

**這一步轉不進包，只出 partial**：
- 設計書沒有線的 id；站只有名字（「冠冕中央 — 番街上城 — …」），而欄位表要每一站有 `id`、`block`（街區 id）、`at`（那塊街區上的標記）。
  街區（`block`）要等切片 C（D5：版面與街區）才有 id，站和標記對不起來（L7）。
- 車資、等車、收哪種錢、掃橋強度散在條列的散文裡（「地鐵 C$2 ＋ 每站 1；輕軌 C$3；……」「地鐵、輕軌 2～6 分鐘，巴士 20 分鐘，渡輪 30 分鐘」），
  沒有逐線的結構（輕軌的每站車資沒寫；渡輪收「人情」，`pay` 只收 cred、cash）。
所以五條線（地鐵紅線、地鐵櫻線、輕軌環線、外環巴士、渡輪）全進 rejected；機械取得的欄位在 `transit_line.partial.json`：
name、kind（地鐵 metro、輕軌 light_rail、巴士 bus、渡輪 ferry）、stops_text（站名依序）、minutes_per_stop、features（特性欄原文）。
「浮空計程車」與「自己的車」不是線，不轉。

`transit_rule`（計程車的數字、尖峰與深夜、乘客數）本來就在規則包（engine/data/rules/transit_rules.json，規則表不走匯入，import-plan 1.9），不轉。

用法：python3 -I tools/import/transit.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/world/DISTRICTS.md'
TOOL = 'tools/import/transit.py'
BATCH = 3
KIND = {'地鐵': 'metro', '輕軌': 'light_rail', '巴士': 'bus', '渡輪': 'ferry'}


def convert(doc_path: str | None = None) -> dict:
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    h = next(x for x in hs if x.level == 3 and x.text.startswith('1.2.1'))
    t = next(x for x in md.tables(doc, h.line, h.end, hs) if x.header[:2] == ['交通', '路線'])
    lines, unresolved, skipped = [], [], {}
    for r in t.rows:
        if not r.ok:
            continue
        name = md.strip_md(r.by['交通'])
        kind = next((v for k, v in KIND.items() if k in name), None)
        if kind is None:
            skipped[name] = {'line': r.line, 'reason': '不是固定的線（浮空計程車與自己的車：transit_rule 與 vehicles 處理）'}
            continue
        mins = re.match(r'^\s*(\d+)\s*分鐘', r.by['時間（每站）'])
        stops = [re.sub(r'（.*?）', '', s).strip() for s in re.split(r'—', md.strip_md(r.by['路線']))]
        e = {'name': name, 'kind': kind, 'stops_text': stops, 'minutes_per_stop': int(mins.group(1)) if mins else None, 'features': md.strip_md(r.by['特性']), 'line': r.line}
        lines.append(e)
        for need, why in (('id', '設計書沒有線的 id'), ('stops[].id、block、at', '站只有名字；街區（block）要等切片 C，標記沒有對照'),
                          ('wait', '等車的分鐘在條列散文裡，不是逐線的 [最少, 最多]'), ('fare', '車資在條列散文裡'), ('pay', '收哪種錢在條列散文裡（渡輪收「人情」，pay 沒有這個值）')):
            unresolved.append({'kind': 'transit_line', 'id': name, 'class': 'missing-required', 'line': r.line, 'text': need, 'reason': f'欄位表必填的 `{need}`：{why}'})
    return {'lines': lines, 'unresolved': unresolved, 'skipped': skipped}


def doc_ids(root: str = ROOT) -> dict:
    return {x['name']: {'line': x['line'], 'title': x['name']} for x in convert(os.path.join(root, DOC))['lines']}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='DISTRICTS 1.2.1 → transit_line（只出 partial）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'transit_line', [], {}, batch)
    rejected = {x['name']: {'kind': 'unresolved', 'problems': [{'path': f'行 {x["line"]}', 'msg': '必填的 id、stops（街區與標記）、wait、fare、pay 設計書沒有成欄；機械取得的欄位在 transit_line.partial.json'}]} for x in r['lines']}
    with open(os.path.join(a.out, 'transit_line.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': r['skipped'], 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    with open(os.path.join(a.out, 'transit_line.partial.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '機械取得的欄位；缺 id、stops（block、at）、wait、fare、pay（必填）。', 'entries': r['lines']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'transit_line：0 筆進包（文件 {len(r["lines"])} 條線，partial 檔已寫；略過 {len(r["skipped"])} 種不是線的交通）')
    return 0


if __name__ == '__main__':
    sys.exit(main())

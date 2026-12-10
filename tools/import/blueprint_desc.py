"""設計圖的說明 `desc`（工單 0cz）。

只用標準庫。items.py 的 main 在設計圖過欄位表之後呼叫 apply()（blueprint_extra 之後）。

出處：docs/gear/ITEMS.md 3.6 節「設計圖的說明」。表頭 `系列｜設計圖的 id｜說明`，一列一個系列，id 欄用「、」分隔、每個 id 包在反引號裡；
這一段說明寫進列出的每一個 id 的設計圖的 `desc`。每張的出處（檔、節、表上的行號）進 blueprint.src.json 的 `desc` 欄。

只轉不改：說明原文照寫（只去掉頭尾空白與 Markdown 的粗體、反引號記號，同 items.txt）；不掃詞、不改寫。
表上的 id 對不到進包的設計圖、同一個 id 寫了兩次（取第一次）、進包的設計圖沒有說明，都記在報告 out/blueprint.desc.json，不猜、不補。
"""
from __future__ import annotations

import json
import os
import re

SECTION = 'ITEMS 3.6 節（設計圖的說明）'
HEADER = ['系列', '設計圖的 id', '說明']
_ID = re.compile(r'`([a-z0-9][a-z0-9_.:-]*)`')


def read_table(c, txt) -> dict[str, dict]:
    """回 {設計圖 id: {'desc': 說明, 'series': 系列名, 'line': 行號}}（c 是 items.Ctx）。"""
    from lib import md
    out: dict[str, dict] = {}
    c.desc_dups = []
    for t in md.tables(c.doc, 1, None, c.hs):
        if t.header[:3] != HEADER:
            continue
        for r in t.rows:
            if not r.ok:
                continue
            desc = txt(r.by['說明'])
            for bid in _ID.findall(r.by['設計圖的 id']):
                if bid in out:
                    c.desc_dups.append({'id': bid, 'line': r.line, 'first_line': out[bid]['line']})
                    continue
                out[bid] = {'desc': desc, 'series': txt(r.by['系列']), 'line': r.line}
    return out


def apply(c, txt, blueprints: list[dict], src: dict, doc: str, out_dir: str, batch: dict) -> dict:
    table = read_table(c, txt)
    ids = {b['id'] for b in blueprints}
    n = 0
    missing = []
    for bp in blueprints:
        row = table.get(bp['id'])
        if row and row['desc']:
            bp['desc'] = row['desc']
            src[bp['id']]['desc'] = {'doc': doc, 'section': SECTION, 'line': row['line'], 'series': row['series']}
            n += 1
        else:
            missing.append(bp['id'])
    report = {
        '寫進 desc 的設計圖': n,
        '進包的設計圖': len(blueprints),
        '沒有說明的設計圖': missing,
        '表上有、包裡沒有的 id': sorted(set(table) - ids),
        '同一個 id 寫了兩次（取第一次）': c.desc_dups,
    }
    with open(os.path.join(out_dir, 'blueprint.desc.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, '_note': '設計圖說明 desc 的報告（0cz）。規則見 tools/import/blueprint_desc.py 檔頭；每張的出處在 blueprint.src.json 的 desc 欄。', 'report': report}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return report

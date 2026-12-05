#!/usr/bin/env python3
"""CHARACTER 4.5.1 特質、4.5.2 缺陷 → `perk`（IMP-19；M7-perk-stats 完成筆記「轉換器要接的」、GP-S2）。

每一張表的一列一個特質：id、名字、點（缺陷是「退」）、說明、「效果（引擎寫法）」、取得。
- 「效果」欄的 `` `checks{…}` ``、`` `stats{…}` ``、`` `effects[…]` ``、`` `grant[…]` ``（JSON 照原樣）分別寫進同名欄位；`` `adult` `` 寫 `adult: true`；
  ⚑（待平衡）的記在出處的 note，不進資料；「（只有說明…）」沒有欄位可寫。**不寫 `provisional`**（清單定案，不再是示意資料）。
- 類別：特質看小標題（街頭、社交、身體、橋與神經、技藝、網路、媒體、慾望、出身）；缺陷看「分類」欄。
- 標籤詞彙照 AQ2（`flee`、`unlock`、`target:street`、`scene`、`position:束縛`；舊寫法 dodge、target:gang、scene:adult、chase、lock、bind 回報）；
  「消息可靠」「筆快」「沒有登記的臉」不寫 `skills`（那個情境裡所有檢定都加）。
- `stats`、`effects` 寫了特質不准給的鍵（ap_max、ap_regen、ram_regen、ep_bonus）或戰鬥修正的名字（hit、evade、initiative……要寫成 `effects: { mod }`）：整筆進 unresolved，不猜。
- GP-S2：被盯上了（`fl_wanted`）、債主纏身（`fl_in_debt`）只有說明、開場的敵對值與債只從生命軌跡來，**不進建角可買的清單**：不輸出（記 unresolved）。

用法：python3 -I tools/import/perks.py [--out DIR] [--doc FILE]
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
DOC = 'docs/systems/CHARACTER.md'
TOOL = 'tools/import/perks.py'
CATEGORY = {'街頭': 'street', '社交': 'social', '身體': 'body', '橋與神經': 'bridge', '技藝': 'craft', '網路': 'net', '媒體': 'media', '慾望': 'desire', '出身': 'origin', '社交與街頭': None}
EXCLUDED = {'fl_wanted': 'GP-S2：被盯上了，開場的敵對值只從生命軌跡來（import-plan V2），不進建角清單',
            'fl_in_debt': 'GP-S2：債主纏身，開場的債只從生命軌跡來（import-plan V2），不進建角清單'}
FORBIDDEN_STATS = ('ap_max', 'ap_regen', 'ram_regen', 'ep_bonus')
BATTLE_MODS = ('hit', 'evade', 'initiative', 'ap_regen', 'ram_regen')
OLD_WORDS = ('dodge', 'target:gang', 'scene:adult', '"chase"', '"lock"', '"bind"')
NO_SKILLS = ('消息可靠', '筆快', '沒有登記的臉')
FIELD = re.compile(r'`(checks|stats|effects|grant)([\{\[].*?[\}\]])`')


def _json_after(cell: str) -> list[tuple[str, object]]:
    out = []
    for m in FIELD.finditer(cell):
        out.append((m.group(1), json.loads(m.group(2))))
    return out


def convert(doc_path: str | None = None) -> dict:
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    entries, src, unresolved = [], {}, []
    sections = [(h, flaw) for h in hs if h.level == 4 for flaw in [h.text.startswith('4.5.2')] if h.text.startswith(('4.5.1', '4.5.2'))]
    for h, flaw in sections:
        group = ''
        lines = doc.span(h.line, h.end)
        for t in md.tables(doc, h.line, h.end, hs):
            if t.header[:1] != ['id']:
                continue
            # 表前最近的粗體小標題
            for ln, text in lines:
                if ln < t.line and re.match(r'^\*\*(.+?)（\d+）\*\*', text.strip()):
                    group = re.match(r'^\*\*(.+?)（\d+）\*\*', text.strip()).group(1)
            group = re.sub(r'（[^）]*）$', '', group)
            ci = {n: i for i, n in enumerate(t.header)}
            for r in t.rows:
                if not r.ok:
                    continue
                pid = md.strip_md(r.cells[0]).strip('` ')
                name = md.strip_md(r.cells[ci['名字']])
                cell = r.cells[ci['效果（引擎寫法）']]
                if pid in EXCLUDED:
                    unresolved.append({'kind': 'perk', 'id': pid, 'class': 'excluded', 'hold': False, 'line': r.line, 'reason': EXCLUDED[pid]})
                    continue
                cat_word = md.strip_md(r.cells[ci['分類']]) if '分類' in ci else group
                cat = CATEGORY.get(cat_word)
                cost_cell = r.cells[ci['退']] if flaw else r.cells[ci['點']]
                try:
                    cost = int(re.search(r'\d+', cost_cell).group(0))
                except AttributeError:
                    unresolved.append({'kind': 'perk', 'id': pid, 'class': 'field-mismatch', 'hold': True, 'line': r.line, 'reason': f'點數讀不出來：{cost_cell}'})
                    continue
                if cat is None:
                    unresolved.append({'kind': 'perk', 'id': pid, 'class': 'dict-miss', 'hold': True, 'line': r.line, 'reason': f'類別「{cat_word}」對不到 perk.category'})
                    continue
                e: dict = {'id': pid, 'name': name, 'category': cat, 'cost': cost, 'flaw': flaw, 'desc': md.strip_md(r.cells[ci['說明']])}
                try:
                    parts = _json_after(cell)
                except ValueError as ex:
                    unresolved.append({'kind': 'perk', 'id': pid, 'class': 'field-mismatch', 'hold': True, 'line': r.line, 'reason': f'效果欄的 JSON 讀不出來：{ex}'})
                    continue
                for k, v in parts:
                    e[k] = v
                if '`adult`' in cell:
                    e['adult'] = True
                bad = [w for w in OLD_WORDS if w in json.dumps(e, ensure_ascii=False)]
                if bad:
                    unresolved.append({'kind': 'perk', 'id': pid, 'class': 'vocabulary', 'hold': True, 'line': r.line, 'reason': f'標籤用了 AQ2 之前的寫法：{"、".join(bad)}'})
                    continue
                if name in NO_SKILLS and 'skills' in (e.get('checks') or {}):
                    del e['checks']['skills']
                    unresolved.append({'kind': 'perk', 'id': pid, 'class': 'approx', 'hold': False, 'line': r.line, 'reason': 'AQ2：這個情境裡所有檢定都加，checks 的 skills 拿掉'})
                forbid = [k for k in (e.get('stats') or {}) if k in FORBIDDEN_STATS or k in BATTLE_MODS]
                forbid += [x.get('mod') or x.get('stat') for x in (e.get('effects') or []) if (x.get('stat') in FORBIDDEN_STATS) or (x.get('mod') in ('ap_regen', 'ram_regen'))]
                if forbid:
                    unresolved.append({'kind': 'perk', 'id': pid, 'class': 'engine-forbidden', 'hold': True, 'line': r.line, 'reason': f'特質不准給 {"、".join(map(str, forbid))}（CHARACTER 5.2；戰鬥修正要寫成 effects 的 mod）'})
                    continue
                probs = schema.check_entry(schema.load_schema('perk'), e)
                if probs:
                    unresolved.append({'kind': 'perk', 'id': pid, 'class': 'schema', 'hold': True, 'line': r.line, 'reason': '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)})
                    continue
                entries.append(e)
                src[pid] = {'doc': DOC, 'section': f'{h.text} / {group or cat_word}', 'line': r.line}
                if '⚑' in cell:
                    src[pid]['note'] = '⚑ 待平衡（數字暫定）'
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='CHARACTER 4.5 特質與缺陷 → perk')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc')
    a = ap.parse_args(argv)
    r = convert(a.doc)
    batch = {'tool': TOOL, 'source': DOC, 'ticket': 'IMP-19', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'perk', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'perk.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    nf = sum(1 for e in r['entries'] if e['flaw'])
    print(f'perk：{len(r["entries"])} 筆（特質 {len(r["entries"]) - nf}、缺陷 {nf}）；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

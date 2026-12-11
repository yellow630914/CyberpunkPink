#!/usr/bin/env python3
"""EVENTS_CITY 委託副本內的四件新事件（DOC-followups：cm_party_crowd、cm_crowd_shield、cm_drunk_target_fit、cm_reporter_footage）→ `event`（IMP-19，AV2）。

事件的整批轉換還沒開；這一支先把這四件的轉換規則（dict/commission_events.json）做成可跑、可驗的樣子：
- 標題、開場文字、選項的短句讀設計書原文；範圍 commission、觸發點 stage、`where`、選項的效果讀字典。
- 類型（`category`）讀設計書原文的「**類型**：」（AW2：記者拍到了改成「機會」後，四件都是機會；字典 `category_words`）。
- 寫不出來的（必定擲到、效果的對象）不寫、不猜，進 unresolved（AW1、AW3）。
- 輸出 out/event_cm.json＋event_cm.src.json（種類是 event），並合成 out/commission-events.pack.json 給 check-pack。

用法：python3 -I tools/import/commission_events.py [--out DIR]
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
DOC = 'docs/content/EVENTS_CITY.md'
TOOL = 'tools/import/commission_events.py'
DICT = os.path.join(HERE, 'dict', 'commission_events.json')
TYPES = os.path.join(HERE, 'dict', 'commission_types.json')


def convert(doc_path: str | None = None) -> dict:
    d = json.load(open(DICT, encoding='utf-8'))
    kinds = json.load(open(TYPES, encoding='utf-8'))['fits']
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    entries, src, unresolved = [], {}, []
    for spec in d['events']:
        h = next((x for x in hs if x.id == spec['id']), None)
        if h is None:
            unresolved.append({'kind': 'event', 'id': spec['id'], 'class': 'missing', 'hold': True, 'reason': f'設計書找不到標題「（`{spec["id"]}`）」'})
            continue
        top = md.bullets(doc, h.line + 1, h.end)
        flat: list = []
        stack = list(top)
        while stack:
            b = stack.pop(0)
            flat.append(b)
            stack = list(b.children) + stack
        bs = {b.label: b for b in top if b.label}
        opening = bs['開場'].body.strip() if '開場' in bs else ''
        where = {k: v for k, v in spec['where'].items() if k != 'kind_words'}
        if 'kind_words' in spec['where']:
            where['kind'] = [kinds[w] for w in spec['where']['kind_words']]
        opts = []
        for i, o in enumerate(spec['options']):
            line = next((b for b in flat if b.text.startswith(o['label'])), None)
            if line is None:
                unresolved.append({'kind': 'event', 'id': spec['id'], 'class': 'missing', 'hold': False, 'line': h.line, 'reason': f'設計書找不到選項「{o["label"]}」'})
            opts.append({'id': f'o{i + 1}', 'text': o['label'], 'outcomes': o['outcomes']})
        e = {'id': spec['id'], 'name': h.title, 'scope': 'commission', 'triggers': ['stage'], 'where': where, 'text': opening, 'options': opts}
        tb = bs.get('類型')
        if tb is None:
            unresolved.append({'kind': 'event', 'id': spec['id'], 'class': 'missing', 'hold': False, 'line': h.line, 'reason': '設計書沒有「**類型**：」，category 不寫'})
        else:
            word = re.split(r'[；;，,。]', tb.body.strip())[0].strip()
            code = d['_meta']['category_words'].get(word)
            if code:
                e['category'] = code
            else:
                unresolved.append({'kind': 'event', 'id': spec['id'], 'class': 'dict-miss', 'hold': False, 'line': h.line, 'reason': f'類型「{word}」不是 category 的值（人情、麻煩、機會、傳聞、買賣、慾望），category 不寫'})
        if tb is not None and '同一件委託不重複' in tb.body:
            e['repeat_days'] = 3   # 0ih：兩件委託連著抽到同一件事件要靠冷卻（同 events.py COMMISSION_REPEAT_DAYS）
        probs = schema.check_entry(schema.load_schema('event'), e)
        if probs:
            unresolved.append({'kind': 'event', 'id': spec['id'], 'class': 'schema', 'hold': True, 'line': h.line, 'reason': '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)})
            continue
        entries.append(e)
        src[spec['id']] = {'doc': DOC, 'section': f'委託副本內的事件 / {h.text}', 'line': h.line}
    notes = d['_meta']['not_expressible']
    for n in notes:
        unresolved.append({'kind': 'event', 'id': None, 'class': 'not-expressible', 'hold': False, 'reason': n})
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='委託副本內四件新事件 → event')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc')
    a = ap.parse_args(argv)
    r = convert(a.doc)
    batch = {'tool': TOOL, 'dict': 'tools/import/dict/commission_events.json', 'source': DOC, 'ticket': 'IMP-19', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'event_cm', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'event_cm.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    p = pack.new_pack('base', '基本世界（委託副本內四件新事件）', 1, 'base', {'event': r['entries']}, adult=True)
    pack.write_pack(os.path.join(a.out, 'commission-events.pack.json'), p)
    print(f'event_cm：{len(r["entries"])} 件進包；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

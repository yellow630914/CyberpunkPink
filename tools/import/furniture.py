#!/usr/bin/env python3
"""FURNITURE → 家具物品（`item`，帶 `furniture` 欄位）與商店貨架（`shop.fixed`）（工單 IMP-61；待修清單 0y）。

讀 docs/content/FURNITURE.md：每個表（表頭「id｜名稱｜功能｜舒適｜佔地｜其他｜風格｜價格｜賣的店｜說明｜依據」）每一列是一件家具。
- item：id、name、desc、category misc、grade（價格分帶，FURNITURE.md 第 1 節）、size 1、legal free、price、tags ['furniture']、trade_category furniture、
  furniture { function, comfort, size, beds?, style?, rooms?, storage?, safe?, seats?, fixed?, adult? }（格式 DOWNTIME 7.5、DATA item.furniture；engine features/home/furn.ts 的 furnProblems）。
- shop.fixed：「賣的店」欄的每一個 shop id，把這一件加進那間店的 `fixed`（貨架上固定放的東西）。店要已經存在於 out/shop.json（world_trade.py 產的）。
- 家具行（0r-7）：第 7 節的表「店｜貨架｜說明」，貨架寫「全部」或「等級 N」，那間家具行（`furniture_store` 種類的 shop）的 `fixed` 多放對應的家具；店不存在或種類不是家具行進 unresolved。
- 出處：item.src.json 與 shop.src.json 每一筆有 doc、section、line；shop 另有 `fixed_furniture`（哪幾件、哪幾行）。

要在 items.py（寫 item.json）與 world_trade.py（寫 shop.json）之後跑；不重複：同 id 的家具會被換掉、shop.fixed 裡的家具 id 重新算。
照原樣、不補：表上沒有的值不寫；對不上的列進 unresolved（hold），不進包。

用法：python3 -I tools/import/furniture.py [--out DIR]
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
OUT = os.path.join(HERE, 'out')
DOC = 'docs/content/FURNITURE.md'
TOOL = 'tools/import/furniture.py'
BATCH = {'batch': 'IMP-61', 'date': '2026-12-09', 'tool': TOOL}
HEADER = ['id', '名稱', '功能', '舒適', '佔地', '其他', '風格', '價格', '賣的店', '說明', '依據']
FUNCS = ('bed', 'workbench', 'surgery', 'netpod', 'stream', 'storage', 'safe', 'restraint', 'mechrack', 'kitchen', 'seat', 'decor', 'charger', 'tank')
STORE_HEADER = ['店', '貨架', '說明']  # 第 7 節：家具行的貨架（0r-7）
# 等級：價格分帶（FURNITURE.md 第 1 節；暫定）
GRADE_BANDS = ((600, 1), (3000, 2), (8000, 3))
GRADE_TOP = 4


def _ticks(s: str) -> list[str]:
    return re.findall(r'`([^`]+)`', s or '')


def grade_of(price: int) -> int:
    for top, g in GRADE_BANDS:
        if price <= top:
            return g
    return GRADE_TOP


def _row(r, section: str, unresolved: list) -> dict | None:
    """一列 → (item 的筆, 賣的店) 或 None（讀不出來進 unresolved）。"""
    by = r.by
    iid = (_ticks(by['id']) or [''])[0]

    def bad(why: str):
        unresolved.append({'kind': 'item', 'id': iid or by['id'], 'class': 'field-mismatch', 'hold': True, 'line': r.line, 'text': by['名稱'], 'reason': why})
        return None

    funcs = _ticks(by['功能'])
    if not funcs or any(f not in FUNCS for f in funcs):
        return bad(f'功能 {funcs} 要是 {"、".join(FUNCS)} 其中的字')
    if not re.fullmatch(r'-?\d+', by['舒適']):
        return bad('舒適要是整數')
    m = re.fullmatch(r'(\d+)\s*[×x]\s*(\d+)', by['佔地'])
    if not m:
        return bad('佔地要寫「寬×高」')
    price_s = by['價格'].replace(',', '')
    if not price_s.isdigit():
        return bad('價格要是整數')
    price = int(price_s)
    fu: dict = {'function': funcs[0] if len(funcs) == 1 else funcs, 'comfort': int(by['舒適']), 'size': [int(m.group(1)), int(m.group(2))]}
    for tok in _ticks(by['其他']):
        k, _, v = tok.partition(':')
        if k in ('beds', 'seats', 'storage') and v.isdigit():
            fu[k] = int(v)
        elif k == 'rooms' and v in ('garage', 'store'):
            fu.setdefault('rooms', []).append(v)
        elif k in ('fixed', 'adult', 'safe') and not v:
            fu[k] = True
        else:
            return bad(f'其他欄的「{tok}」讀不懂（beds:N、seats:N、storage:N、rooms:garage|store、fixed、adult、safe）')
    if by['風格'].strip():
        fu['style'] = by['風格'].strip()
    shops = _ticks(by['賣的店'])
    if not shops:
        return bad('賣的店是空的（每件家具要有地方買）')
    item = {
        'id': iid, 'name': md.strip_md(by['名稱']), 'desc': md.strip_md(by['說明']), 'category': 'misc', 'grade': grade_of(price), 'size': 1, 'legal': 'free',
        'price': price, 'tags': ['furniture'], 'trade_category': 'furniture', 'furniture': fu,
    }
    return {'item': item, 'shops': shops, 'line': r.line, 'section': section, 'basis': by['依據']}


def convert(root: str = ROOT, out: str = OUT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    hs = md.headings(doc)
    unresolved: list[dict] = []
    rows: list[dict] = []
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if t.header != HEADER:
            continue
        sec = t.section.text if t.section else ''
        for r in t.rows:
            if not r.ok:
                unresolved.append({'kind': 'item', 'id': '', 'class': 'field-mismatch', 'hold': True, 'line': r.line, 'text': '', 'reason': '欄數和表頭不一樣'})
                continue
            x = _row(r, sec, unresolved)
            if x:
                rows.append(x)
    ids = [x['item']['id'] for x in rows]
    if len(set(ids)) != len(ids):
        raise ValueError(f'家具 id 重複 {sorted({i for i in ids if ids.count(i) > 1})}')
    table = schema.load_schema('item')
    ok: list[dict] = []
    for x in rows:
        probs = schema.check_entry(table, x['item'])
        if probs:
            unresolved.append({'kind': 'item', 'id': x['item']['id'], 'class': 'schema', 'hold': True, 'line': x['line'], 'text': x['item']['name'], 'reason': '；'.join(p['msg'] for p in probs[:3])})
        else:
            ok.append(x)
    # item.json：先拿掉舊的同 id，再接在最後
    items = json.load(open(os.path.join(out, 'item.json'), encoding='utf-8'))
    isrc = json.load(open(os.path.join(out, 'item.src.json'), encoding='utf-8'))
    mine = {x['item']['id'] for x in ok}
    items = [e for e in items if e['id'] not in mine]
    batch = isrc.pop('_batch', BATCH)
    for x in ok:
        items.append(x['item'])
        isrc[x['item']['id']] = {'doc': DOC, 'section': x['section'], 'line': x['line'], 'basis': x['basis']}
    isrc = {k: v for k, v in isrc.items() if k in {e['id'] for e in items}}
    pack.write_kind(out, 'item', items, isrc, batch)
    # shop.json：fixed 裡的家具 id 重算
    shops = json.load(open(os.path.join(out, 'shop.json'), encoding='utf-8'))
    ssrc = json.load(open(os.path.join(out, 'shop.src.json'), encoding='utf-8'))
    sbatch = ssrc.pop('_batch', BATCH)
    by_shop = {s['id']: s for s in shops}
    all_furn = set(ids)
    for s in shops:
        if 'fixed' in s:
            s['fixed'] = [i for i in s['fixed'] if i not in all_furn]
            if not s['fixed']:
                del s['fixed']
        ssrc[s['id']].pop('fixed_furniture', None)
    for x in ok:
        for sid in x['shops']:
            s = by_shop.get(sid)
            if s is None:
                unresolved.append({'kind': 'shop', 'id': sid, 'class': 'ref', 'hold': True, 'line': x['line'], 'text': x['item']['name'], 'reason': f'「賣的店」的 {sid} 不是現有的店（out/shop.json）'})
                continue
            s.setdefault('fixed', []).append(x['item']['id'])
            ssrc[sid].setdefault('fixed_furniture', {'doc': DOC, 'section': x['section'], 'items': {}})['items'][x['item']['id']] = x['line']
    # 家具行（0r-7）：第 7 節的表「店｜貨架｜說明」：全部、或等級 N（等級 ≤ N）的每一件固定上架
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if t.header != STORE_HEADER:
            continue
        sec = t.section.text if t.section else ''
        for r in t.rows:
            if not r.ok:
                unresolved.append({'kind': 'shop', 'id': '', 'class': 'field-mismatch', 'hold': True, 'line': r.line, 'text': '', 'reason': '欄數和表頭不一樣'})
                continue
            sid = (_ticks(r.by['店']) or [''])[0]
            spec = r.by['貨架'].strip()
            m = re.fullmatch(r'等級\s*(\d+)', spec)
            if spec != '全部' and not m:
                unresolved.append({'kind': 'shop', 'id': sid, 'class': 'field-mismatch', 'hold': True, 'line': r.line, 'text': spec, 'reason': '貨架欄要寫「全部」或「等級 N」'})
                continue
            s = by_shop.get(sid)
            if s is None:
                unresolved.append({'kind': 'shop', 'id': sid, 'class': 'ref', 'hold': True, 'line': r.line, 'text': spec, 'reason': f'家具行的 {sid} 不是現有的店（out/shop.json；街區版面要先有這間設施）'})
                continue
            if s.get('type') not in ('furniture_store', 'furniture_store_cash'):
                unresolved.append({'kind': 'shop', 'id': sid, 'class': 'field-mismatch', 'hold': True, 'line': r.line, 'text': spec, 'reason': f'{sid} 的種類是 {s.get("type")}，不是家具行'})
                continue
            for x in ok:
                if m and x['item']['grade'] > int(m.group(1)):
                    continue
                iid = x['item']['id']
                if iid not in s.get('fixed', []):
                    s.setdefault('fixed', []).append(iid)
                rec = ssrc[sid].setdefault('fixed_furniture', {'doc': DOC, 'section': sec, 'items': {}})
                rec['items'][iid] = r.line
    pack.write_kind(out, 'shop', shops, {k: v for k, v in ssrc.items()}, sbatch)
    with open(os.path.join(out, 'furniture.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': {**BATCH, 'unresolved': len(unresolved)}, 'unresolved': unresolved, 'skipped': {}, 'rejected': {}}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return {'items': len(ok), 'shops': len({s for x in ok for s in x['shops'] if s in by_shop}), 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='FURNITURE → 家具物品與商店貨架')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert(ROOT, a.out)
    print(f'家具 {r["items"]} 件、掛上 {r["shops"]} 間店；沒轉的 {len(r["unresolved"])} 條')
    return 1 if r['unresolved'] else 0


if __name__ == '__main__':
    sys.exit(main())

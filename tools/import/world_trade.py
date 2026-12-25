#!/usr/bin/env python3
"""商店：TRADE 2 → `shop_type`；街區的設施 → `shop`（工單 IMP-30；AUDIT-sliceC S13；import-plan 第 5 節）。

shop_type：dict/shop_types.json（每列是 TRADE 2 的表逐列手轉，notes 說明每個詞怎麼轉；行號由轉換器在 TRADE 2 的表找）。
  17 列 − 診所（服務）＋ 5 個 `_cash` 變體 ＝ 21 種（含引擎資料原有的 4 種：market_stall、maker_direct、bone_yard、cold_storage，
  以設計書的列重新寫；包裡有 shop_type 時 --fill-legacy 不再補舊的）。
shop：out/block.json 裡設施種類屬於 dict/shop_places.json facility_to_type 的每一個設施一間店：
  id `s_<街區去掉 b_>_<標記小寫>`、type、name（設施名字）、district、block、facility。
  不寫：owner（設計書沒有逐店的店主，TRADE 1 說第一次查看時生成）；fixed、fixed_products 只寫基本款（0gb，dict/shop_places.json 的 staples，暫定；家具由 furniture.py 另外接）；fixed_quickhacks（0ku-QH，快駭程式上架：dict/shop_places.json 的 quickhacks 逐間寫）；launder（洗錢據點，0f9）：dict/shop_places.json 的 launders 逐間寫；
  backer 只寫 TRADE 6.1 明寫的（夜市碼頭 胭脂堂）；
  brand（原廠直營只賣自家牌子，M7-small-14）：dict/shop_places.json 的 brands 逐間寫（織女原廠店 orihime；企業大廳 ×3 暫照中央廣場的三家企業，標暫定），其他種類不寫。

用法：python3 -I tools/import/world_trade.py [--out DIR]
"""
from __future__ import annotations

import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from world_common import OUT, load_dict, mk_src, read_json, unres, validate, write_out  # noqa: E402

TOOL = 'tools/import/world_trade.py'
SEC = '2. 商店的種類'


def _rows(doc) -> dict[str, int]:
    """TRADE 2 的表：列名（粗體的種類）→ 行號。"""
    rows: dict[str, int] = {}
    for i, line in enumerate(doc.lines, 1):
        if line.startswith('| **'):
            name = line.split('**')[1]
            rows[name] = i
    return rows


def convert_shop_types(doc) -> dict:
    d = load_dict('shop_types')
    rows = _rows(doc)
    entries, src, unresolved = [], {}, []
    for t in d['types']:
        line = rows.get(t['row'])
        if line is None:
            unresolved.append(unres('shop_type', t['id'], 'dict-miss', 0, t['row'], 'TRADE 2 的表找不到這一列', hold=True))
            continue
        e = {k: v for k, v in t.items() if k not in ('row', 'notes')}
        entries.append(e)
        src[t['id']] = mk_src('TRADE', SEC, line)
        src[t['id']]['row'] = t['row']
        for n in t['notes']:
            unresolved.append(unres('shop_type', t['id'], 'note', line, n, '轉成欄位值的依據與近似（不是錯誤，列出來給平衡與文件代理看）'))
    for s in d['skipped']:
        unresolved.append(unres('shop_type', s['row'], 'skipped', rows.get(s['row'], 0), s['row'], s['reason']))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def convert_shops(doc, out: str = OUT) -> dict:
    p = load_dict('shop_places')
    rows = _rows(doc)
    rowname = {t['id']: t['row'] for t in load_dict('shop_types')['types']}
    blocks = read_json('block.json', out)
    bsrc = read_json('block.src.json', out)
    items = {i['id']: i for i in read_json('item.json', out)}
    qhs = {q['id']: q for q in read_json('quickhack.json', out)}
    bps = {b['id']: b for b in read_json('blueprint.json', out)}
    entries, src, unresolved = [], {}, []
    for b in blocks:
        for fid, f in (b.get('facilities') or {}).items():
            ftype = f['type']
            if ftype in p['not_shop']:
                unresolved.append(unres('shop', f'{b["id"]}/{fid}', 'not-shop', bsrc[b['id']]['line'], f'{f["name"]}（{ftype}）', p['not_shop'][ftype]))
                continue
            t = p['facility_to_type'].get(ftype)
            if t is None:
                continue
            for v in p['cash_variants']:
                if v['type'] == t and (b['district'] in v.get('districts', []) or b['id'] in v.get('blocks', [])):
                    t = v['to']
                    break
            ov = p.get('type_overrides', {}).get(f'{b["id"]}/{fid}')
            if ov:
                t = ov['to']
            sid = f's_{b["id"][2:]}_{fid.lower()}'
            e = {'id': sid, 'type': t, 'name': f['name'], 'district': b['district'], 'block': b['id'], 'facility': fid}
            bk = p['backers'].get(f'{b["id"]}/{fid}')
            if bk:
                e['backer'] = bk['backer']
            # 洗錢據點（0f9；TRADE 7）：dict 的 launders 逐間寫（shop.launder ＝ trade_rule.launder 的鍵）
            ld = p.get('launders', {}).get(f'{b["id"]}/{fid}')
            if ld:
                e['launder'] = ld['site']
            # 原廠直營只賣自家牌子（M7-small-14）：dict 的 brands 表逐間寫；原廠直營沒有牌子的列出來
            br = p.get('brands', {}).get(f'{b["id"]}/{fid}')
            if br:
                e['brand'] = br['brand']
                if br.get('provisional'):
                    unresolved.append(unres('shop', sid, 'brand-provisional', bsrc[b['id']]['line'], f'{f["name"]}：brand＝{br["brand"]}', br['basis']))
            elif t == 'maker_direct':
                unresolved.append(unres('shop', sid, 'brand-missing', bsrc[b['id']]['line'], f['name'], '原廠直營沒有牌子：商品池不分牌子（dict/shop_places.json 的 brands 補）'))
            # 基本款（0gb；暫定）：每間店固定上架的東西，鍵是設施種類（含收現金的變體）
            sp = p.get('staples', {}).get(ftype)
            if sp and t != 'cash_exchange' and not (ov and ov.get('only')):
                fx = [i for i in sp.get('fixed', []) if i in items and items[i].get('price')]
                fp = [i for i in sp.get('fixed_products', []) if i in bps]
                for i in sp.get('fixed', []):
                    if i not in fx:
                        unresolved.append(unres('shop', sid, 'ref', bsrc[b['id']]['line'], i, '基本款的物品不存在或沒有定價，不上架（dict/shop_places.json staples）', hold=True))
                for i in sp.get('fixed_products', []):
                    if i not in fp:
                        unresolved.append(unres('shop', sid, 'ref', bsrc[b['id']]['line'], i, '基本款的成品設計圖不存在，不上架（dict/shop_places.json staples）', hold=True))
                if fx:
                    e['fixed'] = fx
                if fp:
                    e['fixed_products'] = fp
            # 店名與貨對上（0hu；舊 0fg W5）：dict 的 extras 逐間寫，接在基本款後面（不重複）；物品不存在或沒有定價的列出來、不上架
            ex = p.get('extras', {}).get(f'{b["id"]}/{fid}')
            cg = p.get('cargo', {}).get(f'{b["id"]}/{fid}')   # 產地的店固定進的貨物（使用者 2026-12-23）
            if ex or cg:
                have = list(e.get('fixed', []))
                for i in [*(ex or {}).get('fixed', []), *(cg or {}).get('fixed', [])]:
                    if i in items and items[i].get('price'):
                        if i not in have:
                            have.append(i)
                    else:
                        unresolved.append(unres('shop', sid, 'ref', bsrc[b['id']]['line'], i, '店名對應的貨不存在或沒有定價，不上架（dict/shop_places.json extras）', hold=True))
                if have:
                    e['fixed'] = have
                # 逐間寫的成品（v0.1.6 S4：二手甲板行的入門甲板），接在基本款的成品後面
                for i in (ex or {}).get('fixed_products', []):
                    if i not in bps:
                        unresolved.append(unres('shop', sid, 'ref', bsrc[b['id']]['line'], i, '店名對應的成品設計圖不存在，不上架（dict/shop_places.json extras）', hold=True))
                    elif i not in e.get('fixed_products', []):
                        e['fixed_products'] = [*e.get('fixed_products', []), i]
            # 快駭程式上架（0ku-QH）：dict 的 quickhacks 逐間寫（鍵是「街區/設施」），寫成 fixed_quickhacks；沒有定價的不上架
            qh = p.get('quickhacks', {}).get(f'{b["id"]}/{fid}')
            if qh:
                ok = [i for i in qh['fixed'] if i in qhs and qhs[i].get('price')]
                for i in qh['fixed']:
                    if i not in ok:
                        unresolved.append(unres('shop', sid, 'ref', bsrc[b['id']]['line'], i, '快駭程式不存在或沒有定價，不上架（dict/shop_places.json quickhacks）', hold=True))
                if ok:
                    e['fixed_quickhacks'] = ok
            entries.append(e)
            s = mk_src('TRADE', SEC, rows[rowname[t]])
            if qh:
                s['quickhacks_basis'] = qh['basis']
            if ex:
                s['extras_basis'] = ex['basis']
            if sp and t != 'cash_exchange' and not (ov and ov.get('only')):
                s['staples_basis'] = sp['basis']
            s['place'] = {'doc': bsrc[b['id']]['doc'], 'section': bsrc[b['id']]['section'], 'line': bsrc[b['id']]['line'], 'block': b['id'], 'facility': fid}
            if bk:
                s['backer_basis'] = bk['basis']
            if ld:
                s['launder_basis'] = ld['basis']
            if br:
                s['brand_basis'] = br['basis']
            src[sid] = s
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='TRADE → shop_type、shop')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    from world_common import load_doc
    doc = load_doc('TRADE')
    st = convert_shop_types(doc)
    sh = convert_shops(doc, a.out)
    stv = validate('shop_type', st['entries'], st['src'])
    shv = validate('shop', sh['entries'], sh['src'])
    write_out('shop_type', stv, st['unresolved'], TOOL, a.out)
    write_out('shop', shv, sh['unresolved'], TOOL, a.out)
    print(f'shop_type：{len(stv["entries"])} 筆（沒過 {len(stv["rejected"])}）；shop：{len(shv["entries"])} 筆（沒過 {len(shv["rejected"])}）')
    return 0


if __name__ == '__main__':
    sys.exit(main())

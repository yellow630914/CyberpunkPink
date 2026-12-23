#!/usr/bin/env python3
"""網內的店的貨（0ct 後續 1）：SITES 13.3～13.6 節每塊街區後面那張店的表 → `shop`（含 `fixed_constructs`、`fixed_skins`、`open`）與它的 `shop_type`。

不單獨跑：sea_fixed.py 的 write() 在寫完網內的街區之後呼叫 build()（要看得到街區的設施）。

讀：
- dict/net_shops.json：每一間店的「規則」（哪一格設施、哪一種店、SKIN 照 ITEMS 11.8 的哪個「哪裡拿」、構裝的選取、營業時段）與五種店的種類。
  貨不在這裡一件一件寫：SKIN 照 ITEMS 11.8 節那張表的「哪裡拿」那一欄（名字要和寫的一模一樣）；構裝照 out/construct.json 的牌子、類別、系列、等級、合法性。
- docs/gear/ITEMS.md 11.8 節 SKIN 表（表頭有「id」與「哪裡拿」）→ { SKIN id: 哪裡拿 }。
- docs/world/SITES.md 13.9 節表（表頭「店 id｜街區｜設施｜種類｜貨｜營業」）→ 這間店寫在設計書的哪一行（出處）。dict 有、表沒有的店記 hold（兩邊要一致）。
- out/construct.json、out/skin.json：貨的定價與屬性；沒有定價的、比賽版（cs_maze_*）不收。

回 (shop_type 筆, shop 筆, shop 出處, shop_type 出處, unresolved)。每一筆都過欄位表。
"""
from __future__ import annotations

import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import world_common  # noqa: E402
from lib import md, pack, schema  # noqa: E402

ITEMS = 'docs/gear/ITEMS.md'
SITES = 'docs/world/SITES.md'
NET_DISTRICT = 'inner_sea'
SEL_KEYS = {'brand', 'class', 'series', 'legal', 'not_legal', 'grade_min', 'grade_max'}
# 店的機制欄位（0ij）：dict 寫什麼，shop 就帶什麼（欄位表與 trade/model.ts 的 shopProblems 再各查一次）
PERK_KEYS = ('requires', 'order_days', 'reserve_dc', 'warranty', 'bug_die', 'fixed')


def _clean(s: str) -> str:
    return md.strip_md(s or '').replace('`', '').strip()


def _tick(s: str) -> str | None:
    m = re.search(r'`([A-Za-z0-9_.:-]+)`', s or '')
    return m.group(1) if m else None


def skin_sources(root: str) -> dict[str, str]:
    """ITEMS 11.8 節 SKIN 表 → { id: 「哪裡拿」那一格的字 }。"""
    doc = md.load(os.path.join(root, ITEMS))
    hs = md.headings(doc)
    sec = next((h for h in hs if h.text.startswith('11.8 ')), None)
    out: dict[str, str] = {}
    if sec is None:
        return out
    for t in md.tables(doc, sec.line, sec.end, hs):
        head = [_clean(c) for c in t.header]
        if 'id' not in head or '哪裡拿' not in head:
            continue
        for r in t.rows:
            if not r.ok:
                continue
            by = {_clean(k): v for k, v in r.by.items()}
            sid = _tick(by.get('id', ''))
            if sid:
                out[sid] = _clean(by.get('哪裡拿', ''))
    return out


def _doc_rows(root: str) -> tuple[dict[str, int], dict[str, int], str]:
    """SITES 13.9 節的兩張表 → { 店 id: 行號 }（表頭「店 id」）、{ 種類 id: 行號 }（表頭「種類 id」）、節名。"""
    doc = md.load(os.path.join(root, SITES))
    hs = md.headings(doc)
    sec = next((h for h in hs if h.text.startswith('13.9 ')), None)
    shops: dict[str, int] = {}
    types: dict[str, int] = {}
    if sec is None:
        return shops, types, ''
    for t in md.tables(doc, sec.line, sec.end, hs):
        head = [_clean(c) for c in t.header]
        into = shops if head[:1] == ['店 id'] else types if head[:1] == ['種類 id'] else None
        if into is None:
            continue
        for r in t.rows:
            if r.ok:
                sid = _tick(r.cells[0])
                if sid:
                    into[sid] = r.line
    return shops, types, sec.text


def select(constructs: list[dict], sels: list[dict]) -> list[str]:
    """選取（聯集）→ 構裝的 id（照 out 的順序）。比賽版與沒有定價的不收。"""
    def hit(c: dict, s: dict) -> bool:
        if 'brand' in s and c.get('brand') not in s['brand']:
            return False
        if 'class' in s and c.get('class') not in s['class']:
            return False
        if 'series' in s and c.get('series', c['id']) not in s['series']:
            return False
        if 'legal' in s and c.get('legal') not in s['legal']:
            return False
        if 'not_legal' in s and c.get('legal') in s['not_legal']:
            return False
        if 'grade_min' in s and not c.get('grade', 0) >= s['grade_min']:
            return False
        if 'grade_max' in s and not c.get('grade', 0) <= s['grade_max']:
            return False
        return True

    out = []
    for c in constructs:
        if c['id'].startswith('cs_maze_') or not isinstance(c.get('price'), (int, float)) or isinstance(c.get('price'), bool):
            continue
        if any(hit(c, s) for s in sels):
            out.append(c['id'])
    return out


def build(root: str, out: str, blocks: list[dict]) -> tuple[list[dict], list[dict], dict, dict, list[dict]]:
    spec = world_common.load_dict('net_shops')
    un: list[dict] = []

    def bad(kind, id_, line, text, reason):
        un.append({'kind': kind, 'id': id_, 'class': 'field-mismatch', 'hold': True, 'line': line, 'text': text, 'reason': reason})

    src_of, type_src, section = _doc_rows(root)
    sources = skin_sources(root)
    constructs, _ = pack.read_kind(out, 'construct')
    skins, _ = pack.read_kind(out, 'skin')
    skin_by = {s['id']: s for s in skins}
    by_block = {b['id']: b for b in blocks}
    stable = schema.load_schema('shop')
    ttable = schema.load_schema('shop_type')

    types, tsrc = [], {}
    for t in spec['types']:
        e = {k: v for k, v in t.items() if k != 'basis'}
        for p in schema.check_entry(ttable, e):
            bad('shop_type', e['id'], 0, str(p), '欄位表不過')
        types.append(e)
        tline = type_src.get(e['id'])
        if tline is None:
            bad('shop_type', e['id'], 0, e['id'], 'SITES 13.9 節的「店的種類」表沒有這一種（dict/net_shops.json 與設計書要一致）')
            continue
        tsrc[e['id']] = {'doc': SITES, 'section': section, 'line': tline}
    type_ids = {t['id'] for t in types}

    shops, ssrc = [], {}
    for s in spec['shops']:
        sid = s['id']
        line = src_of.get(sid)
        if line is None:
            bad('shop', sid, 0, sid, f'SITES 13.9 節的表沒有這一間（dict/net_shops.json 與設計書要一致）')
            continue
        b = by_block.get(s['block'])
        if b is None or s['facility'] not in (b.get('facilities') or {}):
            bad('shop', sid, line, f'{s["block"]}/{s["facility"]}', '網內街區沒有這一格設施')
            continue
        if s['type'] not in type_ids:
            bad('shop', sid, line, s['type'], 'dict/net_shops.json 的 types 沒有這一種店')
            continue
        e: dict = {'id': sid, 'type': s['type'], 'name': s.get('name') or b['facilities'][s['facility']]['name'],
                   'district': NET_DISTRICT, 'block': s['block'], 'facility': s['facility']}
        if 'open' in s:
            e['open'] = s['open']
        for key in PERK_KEYS:
            if key in s:
                e[key] = s[key]
        if 'constructs' in s:
            for sel in s['constructs']:
                extra = set(sel) - SEL_KEYS
                if extra:
                    bad('shop', sid, line, json.dumps(sel, ensure_ascii=False), f'選取有不認得的鍵：{sorted(extra)}')
            ids = select(constructs, s['constructs'])
            if not ids:
                bad('shop', sid, line, json.dumps(s['constructs'], ensure_ascii=False), '選取之後一件構裝也沒有')
            else:
                e['fixed_constructs'] = ids
        if 'skin_sources' in s:
            ids = []
            for sk in skins:
                if not set((sources.get(sk['id']) or '').split('；')) & set(s['skin_sources']):   # 「哪裡拿」可以用「；」寫好幾個來源（工單 0mg）
                    continue
                if s.get('skin_adult') is not None and bool(sk.get('adult')) != s['skin_adult']:
                    continue
                if isinstance(sk.get('price'), (int, float)):
                    ids.append(sk['id'])
            miss = [k for k, v in sources.items() if v in s['skin_sources'] and k not in skin_by]
            if miss:
                bad('shop', sid, line, ','.join(miss), 'ITEMS 11.8 有、out/skin.json 沒有的 SKIN')
            if not ids:
                bad('shop', sid, line, json.dumps(s['skin_sources'], ensure_ascii=False), '照「哪裡拿」找不到任何 SKIN（名字要和 ITEMS 11.8 的表一模一樣）')
            else:
                e['fixed_skins'] = ids
        if 'showcase' in s:   # 換櫥窗（0ij）：限定款照 ITEMS 11.8「哪裡拿」展開成這一期可輪的 SKIN id
            lim = [sk['id'] for sk in skins if sources.get(sk['id']) in s['showcase']['limited_sources'] and isinstance(sk.get('price'), (int, float))]
            if not lim:
                bad('shop', sid, line, json.dumps(s['showcase'], ensure_ascii=False), '照「哪裡拿」找不到任何限定款 SKIN（名字要和 ITEMS 11.8 的表一模一樣）')
            else:
                e['showcase'] = {'days': s['showcase']['days'], 'limited': lim}
        for p in schema.check_entry(stable, e):
            bad('shop', sid, line, str(p), '欄位表不過')
        shops.append(e)
        ssrc[sid] = {'doc': SITES, 'section': section, 'line': line}
    spec_ids = {s['id'] for s in spec['shops']}
    for sid, line in src_of.items():
        if sid not in spec_ids:
            bad('shop', sid, line, sid, 'SITES 13.9 節的表有、dict/net_shops.json 沒有這一間')
    return types, shops, ssrc, tsrc, un

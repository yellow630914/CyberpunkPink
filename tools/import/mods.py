#!/usr/bin/env python3
"""區與街區的常駐修正 `mods`（M7-engine-E；AUDIT-sliceC AS1；IMP-19）。

區與街區的整筆轉換（切片 C）還沒開；這一支先把 `mods` 做出來，輸出 `out/district_mods.json`、`out/block_mods.json`
（每筆 `{ id, mods }`，附出處），之後區與街區的轉換器照 id 併進 `district.mods`、`block.mods`。

- 街區：SITES 第 2～9 節各街區表的「事件」欄（`生活³ 交易² 衝突¹`）與「白天／夜晚」欄「夜晚」之後的主題（`衝突²`），照 SITES 1.2 的寫法：
  主題 → 六類（生活 favor；衝突、盤查、勢力 trouble；交易 trade；媒體 opportunity；網路、怪談 rumor；誘惑 desire），同一類取高的；
  權重 1 不寫、2 寫 `mult: 1.5`、3 寫 `mult: 2`；夜晚另一筆 `when: night`，只寫權重 2 以上的。
  橋接區（沒有 id 欄的兩張表）與外環公路沒有街區 id，不轉（unresolved）。
- 區：DISTRICTS 第 3～10 節各條「（資料：…`mods: { … }`）」括號裡的字面值（JS 物件寫法，換成 JSON）；同一區幾條併成一個物件，`events`、`checks` 的陣列接起來；
  寫 `block.mods` 的（地下層「越深越怪」）轉成括號裡指名的街區的 `block.mods`。
- 每一筆都照欄位表（district.json、block.json 的 `mods`）驗；街區不能寫 `fame_mult`。數字（1.5、2）是設計書暫定值，不改。

用法：python3 -I tools/import/mods.py [--out DIR]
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
SITES = 'docs/world/SITES.md'
DISTRICTS = 'docs/world/DISTRICTS.md'
TOOL = 'tools/import/mods.py'

CATEGORY = {'生活': 'favor', '衝突': 'trouble', '盤查': 'trouble', '勢力': 'trouble', '交易': 'trade', '媒體': 'opportunity', '網路': 'rumor', '怪談': 'rumor', '誘惑': 'desire'}
SUP = {'¹': 1, '²': 2, '³': 3}
MULT = {2: 1.5, 3: 2}
THEME = re.compile(r'(' + '|'.join(CATEGORY) + r')([¹²³])')


def themes(text: str) -> dict[str, int]:
    """文字裡的「主題權重」→ { 類: 最高權重 }（照第一次出現的順序）。"""
    out: dict[str, int] = {}
    for m in THEME.finditer(text):
        c = CATEGORY[m.group(1)]
        out[c] = max(out.get(c, 0), SUP[m.group(2)])
    return out


def block_mods(day_text: str, night_cell: str) -> tuple[dict, list[str]]:
    notes: list[str] = []
    day = themes(day_text.split('；')[0])
    cut = night_cell.find('夜晚')
    night = themes(night_cell[cut:]) if cut >= 0 else {}
    ev = [{'categories': [c], 'mult': MULT[w]} for c, w in day.items() if w >= 2]
    for c, w in night.items():
        if w >= 2 and w != day.get(c, 1):
            ev.append({'when': 'night', 'categories': [c], 'mult': MULT[w]})
        elif w < 2 and day.get(c, 1) >= 2:
            notes.append(f'夜晚 {c} 權重 {w} 比白天 {day[c]} 低，常駐修正只能放大、不能在夜晚收回；夜晚欄沒轉這一條')
    return ({'events': ev} if ev else {}), notes


# ---- DISTRICTS 括號裡的 JS 物件 → JSON ----

def js_to_json(s: str) -> str:
    s = re.sub(r"'([^']*)'", r'"\1"', s)
    s = re.sub(r'(?<![\w"])([A-Za-z_][A-Za-z0-9_]*)(?![\w"])', lambda m: m.group(1) if m.group(1) in ('true', 'false', 'null') else f'"{m.group(1)}"', s)
    return s


def find_braced(text: str, start: int) -> str:
    depth = 0
    for i in range(start, len(text)):
        if text[i] == '{':
            depth += 1
        elif text[i] == '}':
            depth -= 1
            if depth == 0:
                return text[start:i + 1]
    raise ValueError('大括號沒有關')


def merge(a: dict, b: dict) -> dict:
    for k, v in b.items():
        if k in a:
            if isinstance(a[k], list) and isinstance(v, list):
                a[k] = a[k] + v
            elif a[k] != v:
                raise ValueError(f'同一區的 mods 鍵 {k} 衝突：{a[k]} 對 {v}')
        else:
            a[k] = json.loads(json.dumps(v))
    return a


def check_mods(kind: str, mods: dict) -> list[str]:
    root = schema.load_schema(kind)
    out: list[dict] = []
    schema._check(root, root['properties']['mods'], mods, 'mods', out, 0)
    return [f'{p["path"]}：{p["msg"]}' for p in out]


def convert(sites_path: str | None = None, districts_path: str | None = None) -> dict:
    sdoc = md.load(sites_path or os.path.join(ROOT, SITES))
    ddoc = md.load(districts_path or os.path.join(ROOT, DISTRICTS))
    shs, dhs = md.headings(sdoc), md.headings(ddoc)
    dist_ids = {n: v['id'] for n, v in json.load(open(os.path.join(HERE, 'dict', 'districts.json'), encoding='utf-8'))['districts'].items() if v.get('kind') == 'name'}
    blocks, districts, unresolved = [], [], []
    bsrc: dict = {}
    dsrc: dict = {}
    names: dict[str, str] = {}      # 街區名 → id
    for h in shs:
        if h.level != 2 or not re.match(r'^\d+\. ', h.text):
            continue
        for t in md.tables(sdoc, h.line, h.end, shs):
            if t.header[:2] != ['街區', 'id'] and not (t.header[:1] == ['街區'] and 'id' in t.header):
                if t.header[:1] == ['街區'] and int(h.text.split('.')[0]) <= 9:
                    unresolved.append({'kind': 'block_mods', 'id': None, 'class': 'no-id', 'hold': False, 'line': t.line, 'reason': f'{h.text}：這張街區表沒有 id 欄（橋接區），不轉'})
                continue
            ci, ce, cn = t.header.index('id'), t.header.index('事件'), t.header.index('白天／夜晚')
            for r in t.rows:
                if not r.ok:
                    continue
                bid = md.strip_md(r.cells[ci]).strip('` ')
                name = re.split(r'[（(]', md.strip_md(r.cells[0]))[0].strip()
                names[name] = bid
                mods, notes = block_mods(md.strip_md(r.cells[ce]), md.strip_md(r.cells[cn]))
                for n in notes:
                    unresolved.append({'kind': 'block_mods', 'id': bid, 'class': 'ambiguous', 'hold': False, 'line': r.line, 'reason': n})
                if not mods:
                    continue
                blocks.append({'id': bid, 'mods': mods})
                bsrc[bid] = {'doc': SITES, 'section': f'{h.text} / {name}（事件欄＋夜晚欄；SITES 1.2 的寫法）', 'line': r.line}
    # DISTRICTS
    dmods: dict[str, dict] = {}
    dlines: dict[str, list[int]] = {}
    extra_blocks: dict[str, dict] = {}
    for h in dhs:
        m = re.match(r'^(\d+)\. (.+)$', h.text)
        if h.level != 2 or not m or not 3 <= int(m.group(1)) <= 10:
            continue
        did = next((i for n, i in dist_ids.items() if h.text.endswith(n) or n in h.text), None)
        if did is None:
            unresolved.append({'kind': 'district_mods', 'id': None, 'class': 'dict-miss', 'hold': True, 'line': h.line, 'reason': f'{h.text}：查不到區 id'})
            continue
        for ln, text in ddoc.span(h.line, h.end):
            if '（資料：' not in text or 'mods' not in text.split('（資料：', 1)[1]:
                continue
            tail = text.split('（資料：', 1)[1]
            i = tail.index('mods:') + len('mods:')
            lit = find_braced(tail, tail.index('{', i))
            try:
                obj = json.loads(js_to_json(lit))
            except ValueError as ex:
                unresolved.append({'kind': 'district_mods', 'id': did, 'class': 'parse', 'hold': True, 'line': ln, 'reason': f'{lit}：{ex}'})
                continue
            if 'block.mods' in tail[:i]:
                inner = re.search(r'（([^）]+)）\s*`block\.mods', tail)
                targets = [x.strip() for x in inner.group(1).split('、')] if inner else []
                for tn in targets:
                    bid = names.get(tn)
                    if bid is None:
                        unresolved.append({'kind': 'block_mods', 'id': None, 'class': 'dict-miss', 'hold': True, 'line': ln, 'reason': f'「{tn}」查不到街區 id'})
                        continue
                    extra_blocks[bid] = merge(extra_blocks.get(bid, {}), obj)
                    bsrc.setdefault(bid, {'doc': DISTRICTS, 'section': f'{h.text}（深層街區的 block.mods）', 'line': ln})
                continue
            dmods[did] = merge(dmods.get(did, {}), obj)
            dlines.setdefault(did, []).append(ln)
    for did, mods in dmods.items():
        districts.append({'id': did, 'mods': mods})
        dsrc[did] = {'doc': DISTRICTS, 'section': f'區域規則的「（資料：…mods）」併成一筆（行 {"、".join(map(str, dlines[did]))}）', 'line': dlines[did][0]}
    # 街區：事件傾向與區域規則的 block.mods 併在一起
    byid = {b['id']: b for b in blocks}
    for bid, obj in extra_blocks.items():
        if bid in byid:
            byid[bid]['mods'] = merge(byid[bid]['mods'], obj)
            bsrc[bid]['section'] += '；加 DISTRICTS 的 block.mods'
        else:
            blocks.append({'id': bid, 'mods': obj})
    # 驗
    ok_blocks, ok_dist = [], []
    for kind, lst, ok, src in (('block', blocks, ok_blocks, bsrc), ('district', districts, ok_dist, dsrc)):
        for e in lst:
            probs = check_mods(kind, e['mods'])
            if probs:
                unresolved.append({'kind': f'{kind}_mods', 'id': e['id'], 'class': 'schema', 'hold': True, 'reason': '；'.join(probs)})
                src.pop(e['id'], None)
            else:
                ok.append(e)
    unresolved.append({'kind': 'block_mods', 'id': None, 'class': 'out-of-scope', 'hold': False, 'reason': '外環公路與其他橋接區沒有街區 id（AT1：橋接區用 br_ 前綴，id 還沒進設計書），事件傾向（外環公路「交易² 誘惑¹ 衝突¹」）不轉'})
    return {'blocks': ok_blocks, 'bsrc': bsrc, 'districts': ok_dist, 'dsrc': dsrc, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='區與街區的常駐修正 mods')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'source': [SITES, DISTRICTS], 'ticket': 'IMP-19', 'engine': 'M7-engine-E（district.mods、block.mods）'}
    pack.write_kind(a.out, 'block_mods', r['blocks'], {k: v for k, v in r['bsrc'].items() if k in {b['id'] for b in r['blocks']}}, {**batch, 'count': len(r['blocks'])})
    pack.write_kind(a.out, 'district_mods', r['districts'], r['dsrc'], {**batch, 'count': len(r['districts'])})
    with open(os.path.join(a.out, 'mods.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    print(f'block_mods {len(r["blocks"])} 筆、district_mods {len(r["districts"])} 筆；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

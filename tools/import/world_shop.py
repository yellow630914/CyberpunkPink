#!/usr/bin/env python3
"""店面種類：DOWNTIME 7.11 店面表 → `shop_kind` 五筆（工單 IMP-59；正式包以前沒有 shop_kind）。

出處：docs/systems/DOWNTIME.md 7.11 的店面種類表（欄：種類、能開在、裝潢、每週基礎營收、經營的檢定、附帶）。
- 表上有的欄照表轉：name、districts（能開在；「任何區」不寫）、fitting（裝潢）、base（每週基礎營收）、check.skill（經營的檢定）、
  manager（「店長醫療 3 以上」）。
- 表上沒有、7.11「實作的讀法」與 DATA 的 `shop_kind` 列說的欄（check.attr、weekly、rewards、stages、tags、note）：
  讀引擎資料 engine/data/rules/shop_kinds.json 同 id 那一列（M5-shop，數字都暫定；設計書沒有逐項的表），一個字不改。
  和 base_rules.py 讀 deep_rules.json 同一個做法。
- 表上的欄和引擎那一列對不上的，記在 unresolved（class `mismatch`），出的值照表。
- 不寫的：小型人偶館「中城、下城」的街區限制（shop_kind 沒有街區欄；只寫 districts: [kabuki42]）。

用法：python3 -I tools/import/world_shop.py [--out DIR]
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import md  # noqa: E402
from world_common import OUT, ROOT, clean, district_ids, load_doc, mk_src, unres, validate, write_out  # noqa: E402

TOOL = 'tools/import/world_shop.py'
ENGINE_ROWS = os.path.join(ROOT, 'engine', 'data', 'rules', 'shop_kinds.json')
SECTION = '7.11 店面（店面種類表）'

# 表上的種類名 → id（DATA.md 的 shop_kind 列與 7.11「實作的讀法」：bar、clinic、doll、relay、workshop）
KIND_ID = {'酒吧': 'bar', '診所': 'clinic', '小型人偶館': 'doll', '轉播站': 'relay', '同人工坊': 'workshop'}
# 經營的檢定寫的基本功名 → id（引擎的基本功表；只用來和引擎那一列核對）
SKILL_ID = {'交涉': 'negotiate', '醫療': 'medicine', '誘惑': 'seduce', '表演': 'perform', '機械': 'mechanics'}
# 7.11 表裡的區名寫法 → 區名（dict/districts.json 的鍵）
DISTRICT_ALIAS = {'櫻町巷子': '櫻町'}


def _money(s: str) -> int:
    return int(re.sub(r'[^\d]', '', clean(s)))


def _districts(cell: str, ids: dict[str, str]) -> tuple[list[str] | None, list[str]]:
    """「能開在」欄 → (區 id 陣列或 None（不限）, 說明)。"""
    text = clean(cell)
    if text.startswith('任何區'):
        return None, []
    out: list[str] = []
    notes: list[str] = []
    for part in re.split(r'[、，,]', re.sub(r'（[^）]*）', lambda m: (notes.append(m.group(0)) or ''), text)):
        part = part.strip()
        if not part:
            continue
        name = DISTRICT_ALIAS.get(part, part)
        if name not in ids:
            raise ValueError(f'7.11 能開在欄的「{part}」不是區名')
        if ids[name] not in out:
            out.append(ids[name])
    return out, notes


def _skills(cell: str) -> tuple[list[str], str]:
    """「經營的檢定」欄 → (基本功 id 陣列, 去掉括號的名字)。「交涉或誘惑」是兩項取高。"""
    text = clean(cell)
    head = re.sub(r'（[^）]*）', '', text)
    ids = [SKILL_ID[n.strip()] for n in head.split('或')]
    return ids, text


def convert(doc=None, out: str = OUT) -> dict:
    doc = doc or load_doc('DOWNTIME')
    ids = district_ids()
    engine = {r['id']: r for r in json.load(open(ENGINE_ROWS, encoding='utf-8'))}
    hs = md.headings(doc)
    table = next((t for t in md.tables(doc, 1, len(doc.lines), hs) if t.header[:3] == ['種類', '能開在', '裝潢']), None)
    if table is None:
        raise ValueError('DOWNTIME 找不到 7.11 的店面種類表（表頭「種類｜能開在｜裝潢」）')
    entries, src, unresolved = [], {}, []
    for r in table.rows:
        c = r.cells
        name = clean(c[0])
        kid = KIND_ID.get(name)
        if kid is None or kid not in engine:
            unresolved.append(unres('shop_kind', name, 'missing', r.line, name, '7.11 的種類名對不到 id（DATA 的 shop_kind：bar、clinic、doll、relay、workshop）；這一列不寫', hold=True))
            continue
        row = copy.deepcopy(engine[kid])
        districts, dnotes = _districts(c[1], ids)
        fitting, base = _money(c[2]), _money(c[3])
        skills, check_text = _skills(c[4])
        # 表上的欄：照表
        row['name'] = name
        if districts is not None:
            row['districts'] = districts
        else:
            row.pop('districts', None)
        for key, val, cur in (('fitting', fitting, engine[kid]['fitting']), ('base', base, engine[kid]['base'])):
            if val != cur:
                unresolved.append(unres('shop_kind', kid, 'mismatch', r.line, f'{key} {val}', f'7.11 表寫 {val}，engine/data/rules/shop_kinds.json 寫 {cur}；照表'))
            row[key] = val
        want = skills[0] if len(skills) == 1 else skills
        if want != engine[kid]['check']['skill']:
            unresolved.append(unres('shop_kind', kid, 'mismatch', r.line, check_text, f'7.11 表的檢定基本功是 {want}，引擎那一列是 {engine[kid]["check"]["skill"]}；照表'))
        row['check'] = {**engine[kid]['check'], 'skill': want}
        mm = re.search(r'店長(\S+?)\s*(\d+)\s*以上', check_text)
        if mm:
            sk = SKILL_ID.get(mm.group(1))
            row['manager'] = {'skill': sk, 'min': int(mm.group(2))}
            if row['manager'] != engine[kid].get('manager'):
                unresolved.append(unres('shop_kind', kid, 'mismatch', r.line, check_text, f'7.11 表寫店長 {row["manager"]}，引擎那一列是 {engine[kid].get("manager")}；照表'))
        elif 'manager' in engine[kid]:
            unresolved.append(unres('shop_kind', kid, 'mismatch', r.line, check_text, f'引擎那一列有 manager {engine[kid]["manager"]}，7.11 表沒寫店長的條件；保留引擎的'))
        for n in dnotes:
            unresolved.append(unres('shop_kind', kid, 'field-skipped', r.line, n, f'「{n}」是街區的限制，shop_kind 只有區（districts）；只寫區'))
        entries.append(row)
        s = mk_src('DOWNTIME', SECTION, r.line)
        s['basis'] = ('表上的欄（name、districts、fitting、base、check.skill、manager）照 7.11 表；check.attr、weekly、rewards、stages、tags、note 讀 '
                      'engine/data/rules/shop_kinds.json 同 id 的一列（M5-shop，暫定；7.11「實作的讀法」）')
        src[kid] = s
    if len(entries) != len(KIND_ID):
        unresolved.append(unres('shop_kind', '*', 'missing', table.line, '種類表', f'7.11 表只轉出 {len(entries)} 種，應有 {len(KIND_ID)}'))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='DOWNTIME 7.11 → shop_kind')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    c = convert(out=a.out)
    v = validate('shop_kind', c['entries'], c['src'])
    write_out('shop_kind', v, c['unresolved'], TOOL, a.out)
    print(f'shop_kind：{len(v["entries"])} 筆（沒過 {len(v["rejected"])}）')
    for k, r in v['rejected'].items():
        print(' ', k, r)
    return 1 if v['rejected'] else 0


if __name__ == '__main__':
    sys.exit(main())

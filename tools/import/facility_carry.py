#!/usr/bin/env python3
"""正式包的設施種類把規則包同 id 的功能欄帶回來（0gs）。

為什麼：設施種類是可蓋的（DATA 1.2.1），正式包那一筆整筆蓋掉規則包（engine/data/rules/facility_types.json）同 id 的那一筆。
facility.py 只從 SITES 16 轉 id、name、functions 與少數幾個明寫的欄位（arena、clinic、sleep），所以規則包有、正式包沒寫的功能欄
（craft、dye、unreg_desk、tuning、therapy、bodywork、detox、sleep、edit、stage）整個不見，玩家在那些設施裡找不到服務。

做法（0gs 修法 a）：讀 out/facility_type.json，每一種在規則包有同 id 的，把規則包有而這一筆沒有的功能欄原樣補上。
- 只補缺的鍵；這一筆已經有的欄位（含 functions）一個字不動，不合併、不覆蓋。
- 不碰版面與營業的欄位（`hours`、`map`、`staff`、`reef_chart`、`dive`）：那些是 facility_rooms.py、sea_fixed.py 照 SITES 寫的，
  設計書沒寫就是沒有；`id`、`name`、`functions` 也不碰。
- 規則包沒有的種類（`clam_stall`）不動；包沒有而規則包有的種類（`clinic_black`、`clinic_unlicensed`；`construct_store` 0gw 起 SITES 16.1 有列）不補整筆（那是種類不是欄位，0gb 已記為暫定）。
- 出處：每個補上的欄位記在該筆的 `extra[欄位]`：doc 是規則包檔、section 寫對應的設計書那一列、line 是規則包檔裡那一種的行號。

要在 facility_rooms.py 之後（它改 facility_type 的 hours／map／staff）；重跑結果相同（先拿掉上一次補的鍵再補）。

用法：python3 -I tools/import/facility_carry.py [--out DIR] [--rules PATH]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out')
TOOL = 'tools/import/facility_carry.py'
TICKET = '0gs'
RULES = os.path.join(ROOT, 'engine', 'data', 'rules', 'facility_types.json')
RULES_REL = 'engine/data/rules/facility_types.json'
# 別的步驟擁有的欄位：這支不帶
OWNED = {'id', 'name', 'functions', 'hours', 'map', 'staff', 'reef_chart', 'dive'}
# 規則包的這個欄位對應設計書的哪一處（出處欄用；寫不出對應處的寫 SITES 16 該種類那一列）
BASIS = {
    ('gun_shop', 'craft'): 'SITES 16.1 槍店（修護甲）',
    ('cyber_shop', 'craft'): 'SITES 16.1 義體店',
    ('apparel_shop', 'craft'): 'SITES 16.1 服飾店（修護甲）',
    ('apparel_shop', 'dye'): 'SITES 16.1 服飾店（規則包的 dye 值，設計書只在 DATA 寫過「自己染色」）',
    ('fan_stall', 'craft'): 'SITES 16.1 同人攤（代工）',
    ('fan_stall', 'unreg_desk'): 'SITES 16.1 同人攤；DATA 的 unreg_desk（DOWNTIME 同人工坊）',
    ('fan_stall', 'bodywork'): 'SITES 16.1 同人攤；CRAFTING 8.2 車庫生技（高優先第 4 項；bodywork: { garage: true }）',
    ('tuning_clinic', 'tuning'): 'SITES 16.2 調校診所；LEWD_SYSTEM 4',
    ('sanatorium', 'therapy'): 'SITES 16.2 療養院（心理治療）；DOWNTIME 3.3',
    ('sanatorium', 'bodywork'): 'SITES 16.2 療養院；CHARACTER 1.4；DATA 12 的 bodywork',
    ('mission', 'therapy'): 'SITES 16.2 傳教所（斷線靜修，素體教好感 20）；DOWNTIME 3.3',
    ('aid_clinic', 'detox'): 'SITES 16.2 互助診所（戒斷療程，蜜糖會好感 30 免費）；DOWNTIME 3.5',
    ('pod_shop', 'sleep'): 'SITES 16.3 潛艙店（隔間 10／晚）；DOWNTIME 2.3',
    ('hotel', 'sleep'): 'SITES 16.3 旅館；DOWNTIME 2.3（零級據點 25%、20～40／晚）',
    ('studio', 'edit'): 'SITES 16.3 片場（剪輯）；MEDIA 3',
    ('theater', 'stage'): 'SITES 16.3 舞台與劇場；MEDIA 4.3a',
    ('basement', 'stage'): 'SITES 16.3 地下室舞台；MEDIA 4.3a',
    ('livehouse', 'stage'): 'SITES 16.3 live house；MEDIA 4.3a',
}


def _lines(path: str) -> dict:
    """規則包檔裡每一種的 id 在第幾行（出處的 line）。"""
    out = {}
    with open(path, encoding='utf-8') as f:
        txt = f.read()
    ids = [e['id'] for e in json.loads(txt)]
    for i in ids:
        needle = f'"id": "{i}"'
        pos = txt.find(needle)
        out[i] = txt.count('\n', 0, pos) + 1 if pos >= 0 else 0
    return out


def carry(entries: list[dict], rules: list[dict], line_of: dict | None = None) -> tuple[list[dict], dict, list[dict]]:
    """回 (補完的 entries, 補了什麼 {id: {欄位: 出處}}, unresolved)。不改傳進來的 entries。"""
    by_rule = {r['id']: r for r in rules}
    line_of = line_of or {}
    table = schema.load_schema('facility_type')
    out, added, unresolved = [], {}, []
    for e in entries:
        e = json.loads(json.dumps(e))
        r = by_rule.get(e['id'])
        if r:
            for k, v in r.items():
                if k in OWNED or k in e:
                    continue
                e[k] = json.loads(json.dumps(v))
                added.setdefault(e['id'], {})[k] = {
                    'doc': RULES_REL,
                    'section': f'規則包 {e["id"]}.{k}；對應規格：{BASIS.get((e["id"], k), "SITES 16 該種類那一列")}',
                    'line': line_of.get(e['id'], 0)}
            probs = schema.check_entry(table, e) if e['id'] in added else []
            if probs:
                unresolved.append({'kind': 'facility_type', 'id': e['id'], 'class': 'schema', 'hold': True,
                                   'reason': '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs)})
        out.append(e)
    for r in rules:
        if r['id'] not in {e['id'] for e in entries}:
            unresolved.append({'kind': 'facility_type', 'id': r['id'], 'class': 'whole-type-missing', 'hold': False,
                               'reason': '規則包有這一種、正式包沒有整筆（種類不是欄位，這支不補整筆；0gb 已記為暫定）'})
    return out, added, unresolved


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='設施種類帶回規則包的功能欄（0gs）')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--rules', default=RULES)
    a = ap.parse_args(argv)
    with open(a.rules, encoding='utf-8') as f:
        rules = json.load(f)
    entries, src = pack.read_kind(a.out, 'facility_type')
    batch = src.pop('_batch', {})
    for e in entries:   # 重跑：先拿掉上一次帶來的欄位（facility_rooms 重跑會把自己的欄位排到最後，這裡跟著重排，結果逐位元相同）
        ex = src.get(e['id'], {}).get('extra', {})
        for k in [k for k, v in ex.items() if v.get('doc') == RULES_REL]:
            e.pop(k, None)
            del ex[k]
        if not ex:
            src.get(e['id'], {}).pop('extra', None)
    new, added, unresolved = carry(entries, rules, _lines(a.rules))
    if any(u.get('hold') for u in unresolved):
        print('hold：補上的欄位沒過欄位表，什麼都不寫', file=sys.stderr)
        for u in unresolved:
            print(u, file=sys.stderr)
        return 1
    for fid, fields in added.items():
        ex = src[fid].setdefault('extra', {})
        for k, s in fields.items():
            ex[k] = s
    note = {'tool': TOOL, 'ticket': TICKET, 'carried': sum(len(v) for v in added.values())}
    pack.write_kind(a.out, 'facility_type', new, src, {**batch, 'facility_carry': note})
    with open(os.path.join(a.out, 'facility_carry.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': note, 'unresolved': unresolved}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'facility_type：從規則包帶回 {note["carried"]} 個功能欄（{len(added)} 種）→ {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

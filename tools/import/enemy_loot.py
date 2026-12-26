#!/usr/bin/env python3
"""敵人掉落的純文字項目 → 常見的幾種轉成 `{ item, chance }`（工單 0kq-XC #34）。

背景：名冊的「掉落」轉出來全是 `{ text }`；引擎的 `enemies/loot.ts` 只擲有 `item`／`construct`／`credential`／`blueprint` 的結構項，
純文字項目「收下、不發」，UI 也不顯示。這一張把最常見、查得到物品 id 的幾種（藥、一綑炸藥）轉成 `{ item, chance }`；
「預設」「照預設」只是說「照通則」的空話，去掉；其餘（構裝要解剖、零件的牌子與級、設計圖、憑證、任務道具……）表達不了，原樣留作備註。
首領另外照 dict 的 `boss` 各補一件保證的實物（v0.1.7 F2；ENEMIES 第 7 節）。
資料在 tools/import/dict/enemy_loot.json。要在 enemies、named_enemies、legacy_copy 之後跑；重跑不會重複。

用法（在 repo 根目錄）：python3 -I tools/import/enemy_loot.py
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402

TOOL = 'tools/import/enemy_loot.py'
DICT = os.path.join(HERE, 'dict', 'enemy_loot.json')


def load_dict(path: str = DICT) -> dict:
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def convert(out: str) -> dict:
    d = load_dict()
    enemies, src = pack.read_kind(out, 'enemy')
    enemies = copy.deepcopy(enemies)
    drop = set(d['drop_texts'])
    conv = {c['text']: c['loot'] for c in d['convert']}
    stat = {'dropped': 0, 'converted': 0, 'enemies': set()}
    for e in enemies:
        new = []
        for l in e.get('loot') or []:
            t = l.get('text') if isinstance(l, dict) and set(l) == {'text'} else None
            if t in drop:
                stat['dropped'] += 1
                continue
            if t in conv:
                new.append(dict(conv[t]))
                stat['converted'] += 1
                stat['enemies'].add(e['id'])
                continue
            new.append(l)
        if 'loot' in e or new:
            e['loot'] = new
    stat['boss'] = add_boss_loot(enemies, d.get('boss') or {})
    return {'enemies': enemies, 'src': src, 'stat': stat}


def sure(l) -> bool:
    """這一筆一定掉嗎（保證件）：要改造師解剖才有的不算。"""
    return isinstance(l, dict) and 'needs' not in l and (l.get('top') is True or l.get('chance') == 1)


def add_boss_loot(enemies: list, boss: dict) -> int:
    """首領的保證件（dict 的 boss）放在掉落的第一筆；已經有保證件的不動（重跑不會重複）。

    具名敵人自己沒有 loot 時，寫了 loot 會整欄蓋掉本兵種（base）的，所以把 base 原本真的會掉的帶過來。
    """
    before = {e['id']: copy.deepcopy(e.get('loot') or []) for e in enemies}
    n = 0
    for e in enemies:
        drop = boss.get(e['id'])
        if not drop or any(sure(l) for l in e.get('loot') or []):
            continue
        rest = e['loot'] if 'loot' in e else [l for l in before.get(e.get('base'), []) if set(l) != {'text'} and not sure(l)]
        e['loot'] = [dict(drop), *rest]
        n += 1
    return n


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='敵人掉落的純文字項目轉成 { item, chance }')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert(a.out)
    _, old = pack.read_kind(a.out, 'enemy')
    batch = dict(old.get('_batch') or {}, enemy_loot={'tool': TOOL, 'ticket': '0kq-XC', 'converted': r['stat']['converted'], 'dropped': r['stat']['dropped'], 'boss': r['stat']['boss'], 'note': '常見的幾種掉落轉成 { item, chance }；「預設」去掉；其餘留 { text }；首領補一件保證的實物'})
    pack.write_kind(a.out, 'enemy', r['enemies'], r['src'], batch)
    print(f'enemy_loot：{r["stat"]["converted"]} 筆轉成 { "{item, chance}" }（{len(r["stat"]["enemies"])} 隻）、{r["stat"]["dropped"]} 筆「預設」去掉、{r["stat"]["boss"]} 隻首領補保證件')
    return 0


if __name__ == '__main__':
    sys.exit(main())

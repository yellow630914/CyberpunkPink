#!/usr/bin/env python3
"""備用近戰（工單 fix-r52 E5）：人類敵人的武器如果全部是打不傷沒有橋的人的（神經、快感），最後面補一把物理近戰。

- 只補人（kind 是 human、unbridged）：機娘、蕾絲、程式、機甲、吉祥物不補；掛在格上的、沒有武器的（支援型、網內的化身）不補。
- 警備、保全類是警棍（dict/enemy_backup.json 的 baton_ids），其餘是空手。
- 只動正式包裡的內建敵人；玩家匯入的敵人不經過這裡，照他自己的資料。
- 有 base、自己沒寫 weapons 的沿用 base 的，不另外補。
- 要在 enemies、named_enemies、legacy_copy 之後跑；重跑不會重複（已經有備用的先拿掉再算）。

用法（在 repo 根目錄）：python3 -I tools/import/enemy_backup.py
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

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
TOOL = 'tools/import/enemy_backup.py'
DICT = os.path.join(HERE, 'dict', 'enemy_backup.json')
CLASSES = os.path.join(ROOT, 'engine', 'data', 'rules', 'weapon_classes.json')
MARK = 'backup'
PEOPLE = ('human', 'unbridged')
NO_BRIDGE_NO_HARM = ('neural', 'pleasure')


def load(path: str):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def resolved(by: dict[str, dict], e: dict, depth: int = 0) -> dict:
    """base 展開之後的樣子（只看這裡用得到的上層欄位：自己寫的蓋掉 base 的）。"""
    base = by.get(e.get('base') or '')
    return {**resolved(by, base, depth + 1), **e} if base is not None and depth < 8 else dict(e)


def damage_type(classes: dict[str, dict], w: dict) -> str | None:
    """這一把打出去的傷害類型：附帶效果換掉的算換過的（和引擎的 weaponDamageType 同一條）。"""
    fx = w.get('fx') if isinstance(w.get('fx'), dict) else {}
    return fx.get('type') or w.get('type') or (classes.get(w['class']) or {}).get('type')


def needs(by: dict[str, dict], classes: dict[str, dict], e: dict) -> bool:
    if 'weapons' not in e:
        return False
    r = resolved(by, e)
    if r.get('kind') not in PEOPLE or (r.get('position') or {}).get('size') == 'overlay' or r.get('mode') == 'none':
        return False
    return bool(r['weapons']) and all(damage_type(classes, w) in NO_BRIDGE_NO_HARM for w in r['weapons'])


def add_backup(entries: list[dict], d: dict | None = None, classes: dict[str, dict] | None = None) -> list[str]:
    """在原地補；回傳補了哪幾個。"""
    d = d if d is not None else load(DICT)
    classes = classes if classes is not None else {c['id']: c for c in load(CLASSES)}
    for e in entries:
        if isinstance(e.get('weapons'), list):
            e['weapons'] = [w for w in e['weapons'] if MARK not in (w.get('traits') or [])]
    by = {e['id']: e for e in entries}
    done = [e for e in entries if needs(by, classes, e)]
    batons = set(d['baton_ids'])
    for e in done:
        e['weapons'].append(copy.deepcopy(d['baton'] if e['id'] in batons else d['default']))
    return [e['id'] for e in done]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='武器全部打不傷沒有橋的人的人類敵人，補一把備用近戰')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    entries, src = pack.read_kind(a.out, 'enemy')
    d = load(DICT)
    done = add_backup(entries, d)
    lost = sorted(set(d['baton_ids']) - set(done))
    batch = dict(src.get('_batch') or {}, enemy_backup={'tool': TOOL, 'ticket': 'fix-r52 E5', 'count': len(done)})
    pack.write_kind(a.out, 'enemy', entries, src, batch)
    print(f'enemy_backup：{len(done)} 個人類敵人補了備用近戰（警棍 {len(done) - len([i for i in done if i not in d["baton_ids"]])}、空手 {len([i for i in done if i not in d["baton_ids"]])}）')
    if lost:
        print('  ! 字典列了警棍、但不用補（或不在包裡）：' + '、'.join(lost), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())

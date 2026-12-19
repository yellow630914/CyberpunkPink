#!/usr/bin/env python3
"""分段委託：讀起來像換了地方的段改配另一張圖（工單 0la-C；DECISIONS 2026-12-19「方案甲」）。

出處：docs/log/DECISIONS.md 2026-12-19（使用者）「分段委託的地圖」；資料表是 tools/import/commission_maps.json
（每一筆寫了委託 id、第幾段、新的地圖與圖頁、文件出處與理由）。

做法：在 series.py 之後（out/commission.json 已經有 quests.py 的內嵌委託與 series.py 的 c_* 範例）把表上的段改成新圖：
 - 現實面的 map、sheet 換成表上的；
 - 分支的入口照新圖頁的 E 標記重算（沿用原本那一段有的分支種類，潛行要 2 個以上入口、交涉要 3 個以上；入口避開守衛的視線，
   算法和 q_embed._entry_plan 同一個）；
 - 原本的目標是 reach：換成新圖頁的 X（出口）標記，和分支的入口一起挑，入口不貼著 X（q_embed.pick_reach；0lc-A；以前是第一個 X，有的就在入口旁邊）；
   原本有別種目標（take、check、scene）時不自動換，要在表上寫 goal_at；表上寫了 goal_at 的 reach 也是入口不挑貼著它的（q_embed.plan_away）；
 - 有遭遇的段，新圖頁要有守衛崗位 G；沒有就報錯（不猜）。
只動表上的段；重跑結果一樣（不依賴上一次的結果）。轉換器不改寫字詞（最高準則）。
用法：python3 -I tools/import/commission_maps.py [--out DIR]
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import q_embed, sight  # noqa: E402
from world_common import OUT, ROOT  # noqa: E402

TOOL = 'tools/import/commission_maps.py'
TABLE = os.path.join(ROOT, 'tools', 'import', 'commission_maps.json')


def _load(path: str):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def _sheet_of(maps: dict, mid: str, sid: str) -> dict:
    m = maps.get(mid)
    if m is None:
        raise SystemExit(f'commission_maps：地圖 {mid} 不在 special_map 裡')
    sh = next((s for s in m['sheets'] if s['id'] == sid), None)
    if sh is None:
        raise SystemExit(f'commission_maps：地圖 {mid} 沒有圖頁 {sid}')
    return sh


def apply_one(c: dict, o: dict, maps: dict) -> None:
    idx = o['stage'] - 1
    if idx < 0 or idx >= len(c['stages']):
        raise SystemExit(f'commission_maps：{c["id"]} 沒有第 {o["stage"]} 段')
    face = c['stages'][idx]['faces'].get('meat')
    if face is None:
        raise SystemExit(f'commission_maps：{c["id"]} 第 {o["stage"]} 段沒有現實面')
    sh = _sheet_of(maps, o['map'], o['sheet'])
    cells = sh.get('cells') or []
    entries = [x for x in cells if x.get('mark') == 'E']
    enc = face.get('encounter') or []
    if not entries:
        raise SystemExit(f'commission_maps：{o["map"]}/{o["sheet"]} 沒有入口（E）')
    if enc and not any(x.get('mark') == 'G' for x in cells):
        raise SystemExit(f'commission_maps：{o["map"]}/{o["sheet"]} 沒有守衛崗位（G），{c["id"]} 第 {o["stage"]} 段有遭遇')
    kinds = [b['kind'] for b in face.get('branches') or []] or ['assault']
    kinds = [k for k in kinds if k == 'assault' or (k == 'stealth' and len(entries) >= 2) or (k == 'talk' and len(entries) >= 3)]
    goal = face.get('goal')
    xs: list = []
    if o.get('goal_at'):
        if not goal:
            raise SystemExit(f'commission_maps：{c["id"]} 第 {o["stage"]} 段原本沒有目標，不能寫 goal_at')
        goal['at'] = o['goal_at']
    elif goal and goal.get('kind') == 'reach':
        xs = [m['id'] for m in cells if m.get('mark') == 'X']
        if not xs:
            raise SystemExit(f'commission_maps：{o["map"]}/{o["sheet"]} 沒有出口（X），{c["id"]} 第 {o["stage"]} 段的目標是走到出口')
        goal['at'] = xs[0]
    elif goal and goal.get('kind') in ('take', 'check', 'scene'):
        raise SystemExit(f'commission_maps：{c["id"]} 第 {o["stage"]} 段的目標是 {goal["kind"]}，表上要寫 goal_at')
    if goal and goal.get('at'):
        if not any(m.get('id') == goal['at'] for m in cells):
            raise SystemExit(f'commission_maps：{o["map"]}/{o["sheet"]} 找不到標記 {goal["at"]}')
    if len(xs) > 1:
        goal['at'], plan, _seen = q_embed.pick_reach(sh, entries, len(enc), kinds, {}, xs)
    else:
        plan, _seen = q_embed.plan_away(sh, entries, len(enc), kinds, {}, goal.get('at') if goal and goal.get('kind') == 'reach' else None)
    old = {b['kind']: b for b in face.get('branches') or []}
    face['branches'] = [{**old.get(k, {'id': k, 'kind': k}), 'entry': plan[k]} for k in kinds]
    face['map'] = o['map']
    face['sheet'] = o['sheet']
    face.pop('post', None)


def run(out: str = OUT, table: str = TABLE) -> int:
    data = _load(table)
    comms = _load(os.path.join(out, 'commission.json'))
    maps = {m['id']: m for m in _load(os.path.join(out, 'special_map.json'))}
    by_id = {c['id']: c for c in comms}
    n = 0
    for o in data['overrides']:
        c = by_id.get(o['commission'])
        if c is None:
            raise SystemExit(f'commission_maps：委託 {o["commission"]} 不在 commission.json 裡')
        apply_one(c, o, maps)
        n += 1
    with open(os.path.join(out, 'commission.json'), 'w', encoding='utf-8') as f:
        json.dump(comms, f, ensure_ascii=False, indent=2)
        f.write('\n')
    sp = os.path.join(out, 'commission.src.json')
    if os.path.exists(sp):
        src = _load(sp)
        if isinstance(src.get('_batch'), dict):
            src['_batch']['maps_0la_c'] = {'tool': TOOL, 'table': 'tools/import/commission_maps.json', 'segments': n, 'ticket': '0la-C'}
        with open(sp, 'w', encoding='utf-8') as f:
            json.dump(src, f, ensure_ascii=False, indent=2)
            f.write('\n')
    print(f'commission_maps：改了 {n} 段（{len({o["commission"] for o in data["overrides"]})} 件委託）')
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    return run(a.out)


if __name__ == '__main__':
    sys.exit(main())

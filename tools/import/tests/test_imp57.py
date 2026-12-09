"""IMP-57：正式世界住處的家園版面（HOME_LAYOUTS → special_map `map_home_*`；residence.layouts）。

每個住處從起始等級到上限的每一級都有版面、種類是 home、有一個大門；有放得下一張床（1 × 2）的房間、從大門走得到；
高一級包含低一級（V47）；放得下機甲的住處每一級都有一間 garage 的房間、擺得下 3 × 2 的整備架；三級有一樓店面。
dev/work/IMP-57.md；待修清單 0i。要先跑過 tools/import/build_all.py（讀 out/）。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'import', 'out')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'import'))

import home_maps  # noqa: E402

WALK = set('.,+E')


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def reach(sheet, starts):
    """從 starts 走得到的格子（版面字元 . , + E 可走）。"""
    lay = sheet['layout']
    h, w = len(lay), len(lay[0])
    seen, todo = set(), list(starts)
    while todo:
        x, y = todo.pop()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h) or lay[y][x] not in WALK:
            continue
        seen.add((x, y))
        todo += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return seen


def rects(sheet, rooms, zone, w, h, ok):
    """房間 zone 裡 w × h 都是 ok 的地板的左上角。"""
    out = []
    lay, zn = sheet['layout'], sheet['zones']
    for y in range(len(lay) - h + 1):
        for x in range(len(lay[0]) - w + 1):
            if all((x + i, y + j) in ok and zn[y + j][x + i] == zone and lay[y + j][x + i] == '.' for i in range(w) for j in range(h)):
                out.append((x, y))
    return out


class HomeLayouts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.res = load('residence.json')
        cls.maps = {m['id']: m for m in load('special_map.json')}

    def levels(self, r):
        lo = max(1, r['level'])
        return list(range(lo, r.get('max_level', r['level']) + 1))

    def test_nine_residences_every_level_has_a_home_map(self):
        self.assertEqual(len(self.res), 9)
        for r in self.res:
            self.assertIn('layouts', r, r['id'])
            self.assertEqual(sorted(r['layouts']), [str(n) for n in self.levels(r)], r['id'])
            for lv, mid in r['layouts'].items():
                self.assertIn(mid, self.maps, f'{r["id"]} {lv} 級')
                self.assertEqual(self.maps[mid]['kind'], 'home', mid)

    def test_sixteen_maps_no_unresolved(self):
        c = home_maps.convert()
        self.assertEqual(c['unresolved'], [])
        self.assertEqual(len(c['entries']), 16)
        self.assertEqual(sum(len(e['sheets']) for e in c['entries']), 20)
        self.assertEqual({m for m in c['doc_ids']}, {m['id'] for m in c['entries']})

    def test_door_bed_and_walkable_from_door(self):
        for r in self.res:
            for lv, mid in r['layouts'].items():
                m = self.maps[mid]
                main = m['sheets'][0]
                doors = [c for c in main.get('cells', []) if c['mark'] == 'E']
                self.assertEqual(len(doors), 1, mid)
                dx, dy = doors[0]['at']
                self.assertEqual(main['layout'][dy][dx], 'E', mid)
                ok = reach(main, [(dx, dy)])
                # 每一間房的地板有一格走得到（房間從大門走得到）
                for z, room in m['rooms'].items():
                    cells = [(x, y) for y, row in enumerate(main['zones']) for x, ch in enumerate(row) if ch == z and main['layout'][y][x] == '.']
                    if not cells:   # 前場 f、後場 k 在一樓店面那一張，從樓上的連接格走下去
                        self.assertTrue(z in 'fk' and any(ch == z for row in m['sheets'][1]['zones'] for ch in row), f'{mid} 的房間 {z} 沒有地板')
                        continue
                    self.assertTrue(any(c in ok for c in cells), f'{mid} 的房間 {z} 從大門走不到')
                # 有床：非固定用途的房間裡放得下一張 1 × 2（或 2 × 1）的床、床的兩格都走得到
                beds = [(z, p) for z, room in m['rooms'].items() if 'fixed_use' not in room and (rects(main, m['rooms'], z, 1, 2, ok) or rects(main, m['rooms'], z, 2, 1, ok))
                        for p in (rects(main, m['rooms'], z, 1, 2, ok) + rects(main, m['rooms'], z, 2, 1, ok))[:1]]
                self.assertTrue(beds, f'{mid} 沒有放得下床的地方')
                self.assertIn('m', [z for z, _ in beds], f'{mid} 的主室放不下床')

    def test_each_level_contains_the_lower_one(self):
        for r in self.res:
            lvs = self.levels(r)
            for a, b in zip(lvs, lvs[1:]):
                lo, up = self.maps[r['layouts'][str(a)]]['sheets'][0], self.maps[r['layouts'][str(b)]]['sheets'][0]
                self.assertEqual(lo['cells'][0]['at'], up['cells'][0]['at'], f'{r["id"]} 大門換位了')
                for y, row in enumerate(lo['layout']):
                    for x, ch in enumerate(row):
                        self.assertEqual(ch, up['layout'][y][x], f'{r["id"]} {a}→{b} 級 ({x},{y})')
                        self.assertEqual(lo['zones'][y][x], up['zones'][y][x], f'{r["id"]} {a}→{b} 級區塊 ({x},{y})')

    def test_level_three_has_shop_sheet_linked_both_ways(self):
        n = 0
        for r in self.res:
            for lv, mid in r['layouts'].items():
                m = self.maps[mid]
                if lv != '3':
                    self.assertEqual(len(m['sheets']), 1, mid)
                    continue
                n += 1
                main, shop = m['sheets']
                self.assertEqual((main['id'], shop['id']), ('main', 'shop'), mid)
                self.assertEqual(main['links'][0]['to'], 'shop')
                self.assertEqual(shop['links'][0]['to'], 'main')
                lx, ly = main['links'][0]['land']
                self.assertEqual(shop['layout'][ly][lx], '.', mid)
                self.assertTrue({'f', 'k'} <= set(m['rooms']) and m['rooms']['k'].get('store'), mid)
        self.assertEqual(n, 4)

    def test_garage_residences_have_a_garage_room_that_fits_a_mech_rack(self):
        garage = {r['id'] for r in self.res if r.get('garage')}
        self.assertEqual(garage, {'rs_oldport_container', 'rs_under_bunker', 'rs_rustbelt_garage', 'rs_glass_shore_villa'})
        for r in self.res:
            for lv, mid in r['layouts'].items():
                m = self.maps[mid]
                gz = [z for z, room in m['rooms'].items() if room.get('garage')]
                if r['id'] not in garage:
                    self.assertEqual(gz, [], mid)
                    continue
                self.assertEqual(len(gz), 1, mid)
                main = m['sheets'][0]
                ex, ey = main['cells'][0]['at']
                ok = reach(main, [(ex, ey)])
                self.assertTrue(rects(main, m['rooms'], gz[0], 3, 2, ok) or rects(main, m['rooms'], gz[0], 2, 3, ok), f'{mid} 的車庫放不下整備架')

    def test_rooms_follow_rules_table(self):
        for r in self.res:
            for lv, mid in r['layouts'].items():
                rooms = self.maps[mid]['rooms']
                self.assertEqual(rooms['b'], {'name': '浴廁', 'slots': 2, 'fixed_use': '浴廁'}, mid)
                want = {1: {'m', 'b'}, 2: {'m', 'b', 'c', 'd', 'e'}, 3: {'m', 'b', 'c', 'd', 'e', 'f', 'k'}}[int(lv)]
                self.assertEqual(set(rooms), want, mid)

    def test_src_points_to_home_layouts(self):
        src = load('special_map.src.json')
        for r in self.res:
            for mid in r['layouts'].values():
                self.assertEqual(src[mid]['doc'], 'docs/content/HOME_LAYOUTS.md')
                self.assertTrue(re.match(r'^\d+\.\d+ ', src[mid]['section'].split(' / ')[0].lstrip('# ')) or src[mid]['section'])
        rsrc = load('residence.src.json')
        for r in self.res:
            self.assertIn('HOME_LAYOUTS', rsrc[r['id']]['layouts_basis'])


if __name__ == '__main__':
    unittest.main()

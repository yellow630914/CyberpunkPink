"""0r-5：設施的小地圖（docs/content/FACILITY_LAYOUTS.md、tools/import/facility_rooms.py；dev/work/0r-5-templates.md）。

範本 18 張、每一種的 map／staff／hours、個別店的 open、出入口不開小地圖。表照 SITES 16.6、17.5 節抄在這裡（表改了這裡跟著改）。
要先跑過 tools/import/build_all.py（讀 out/）。
"""
import copy
import json
import os
import shutil
import sys
import tempfile
import unittest
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'import', 'out')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'import'))

import facility_rooms  # noqa: E402
import facility_carry  # noqa: E402
import sea_fixed  # noqa: E402

M = ['morning', 'noon', 'afternoon']
TEMPLATES = {
    'map_fac_shop': ([9, 6], True, {t: '店員' for t in ['convenience_store', 'pharmacy', 'gun_shop', 'cyber_shop', 'apparel_shop', 'maker_direct', 'pawn_shop', 'electronics_row', 'gacha_hall', 'tape_street', 'furniture_store', 'adult_shop']}),
    'map_fac_stall': ([7, 5], False, {t: '攤主' for t in ['market_stall', 'fan_stall', 'black_market', 'cold_storage', 'platform_market']}),
    'map_fac_diner': ([9, 6], True, {'diner': '老闆'}),
    'map_fac_bar': ([11, 7], True, {'club_bar': '調酒師'}),
    'map_fac_clinic': ([9, 7], True, {t: '醫師' for t in ['clinic', 'clinic_unlicensed', 'clinic_black', 'aid_clinic', 'tuning_clinic', 'sanatorium']}),
    'map_fac_hotel': ([9, 7], True, {'hotel': '櫃台'}),
    'map_fac_fixer': ([7, 5], True, {'fixer_shop': '看店的'}),
    'map_fac_casino': ([11, 7], True, {'casino': '莊家'}),
    'map_fac_theater': ([11, 7], True, {t: '售票口' for t in ['theater', 'basement', 'livehouse']}),
    'map_fac_garage': ([11, 7], False, {t: '技師' for t in ['gas_garage', 'vehicle_mod_shop', 'used_car_lot']}),
    'map_fac_pod': ([9, 6], True, {'pod_shop': '店員'}),
    'map_fac_bath': ([9, 6], True, {'bathhouse': '櫃台'}),
    'map_fac_hall': ([9, 6], True, {'training_site': '教練', 'police_station': '值班的警員'}),
    'map_fac_chapel': ([9, 6], True, {'shrine': '神職的人', 'mission': '神職的人'}),
    'map_fac_work': ([11, 7], True, {'workplace': '工頭'}),
    'map_fac_studio': ([11, 7], True, {'studio': '導演'}),
    'map_fac_landmark_in': ([7, 5], True, {}),
    'map_fac_landmark_out': ([7, 5], False, {}),
}
BUILTIN = {'doll_house': '調酒師', 'maid_cafe': '女僕長'}
NO_MAP = ['transit_stop', 'notice_board', 'cash_exchange', 'landmark', 'arena', 'clam_stall']  # clam_stall：0cr 決定 3A 的網內攤子（SITES 17.5 節；sea_fixed.py 補）
HOURS = {
    'market_stall': {'time': M}, 'pharmacy': {'time': ['dawn', *M, 'prime']}, 'gun_shop': {'time': [*M, 'prime', 'late']},
    'cyber_shop': {'time': M}, 'electronics_row': {'time': M}, 'apparel_shop': {'time': [*M, 'prime']}, 'maker_direct': {'time': M},
    'fan_stall': {'time': ['prime', 'late'], 'weekday': [5]}, 'black_market': {'time': ['prime', 'late']}, 'cold_storage': {'time': ['late']},
    'gacha_hall': {'time': [*M, 'prime', 'late']}, 'pawn_shop': {'time': [*M, 'prime', 'late']}, 'furniture_store': {'time': M},
    'used_car_lot': {'time': M}, 'sanatorium': {'time': M}, 'studio': {'time': M},
    'diner': {'time': ['dawn', *M, 'prime']}, 'club_bar': {'time': ['prime', 'late']}, 'doll_house': {'time': ['prime', 'late', 'dawn']},
    'maid_cafe': {'time': [*M, 'prime']}, **{t: {'time': ['afternoon', 'prime']} for t in ['theater', 'basement', 'livehouse']}, 'casino': {'time': ['prime', 'late']},
    'arena': {'time': ['prime', 'late']}, 'training_site': {'time': [*M, 'prime']}, 'cash_exchange': {'time': ['prime', 'late']},
}
PL = ['prime', 'late']
OPEN = [
    ('b_oldport_night_market', 'F3', 'market_stall', {'time': [*M, *PL]}),   # v0.1.8 C1
    ('b_oldport_night_market', 'F4', 'black_market', {'time': [*PL, 'dawn']}), ('b_oldport_night_market', 'F5', 'cash_exchange', {'time': [*PL, 'dawn']}),   # fix-long T2-33
    ('b_kabuki42_hotel_slope', 'F3', 'pharmacy', {}), ('b_oldport_night_market', 'F6', 'gun_shop', {'time': PL}), ('b_oldport_warehouse', 'F8', 'gun_shop', {'time': PL}),
    ('b_kabuki42_knife_alley', 'F9', 'cyber_shop', {'time': PL}), ('b_kabuki42_knife_alley', 'F10', 'cyber_shop', {'time': PL}),
    ('b_sakuramachi_denki', 'F2', 'electronics_row', {'time': [*M, 'prime', 'late']}),
    ('b_kabuki42_knife_alley', 'F2', 'clinic_unlicensed', {'time': PL}), ('b_kabuki42_knife_alley', 'F3', 'clinic_unlicensed', {'time': PL}),
    ('b_kabuki42_knife_alley', 'F4', 'clinic_unlicensed', {'time': PL}), ('b_kabuki42_knife_alley', 'F5', 'clinic_black', {'time': PL}),
    ('b_oldport_night_market', 'F2', 'clinic_black', {}), ('b_hive_atrium', 'F6', 'diner', {}), ('b_kabuki42_lower', 'F5', 'diner', {}),
    ('br_ring_road', 'F3', 'diner', {}), ('b_kabuki42_mid_south', 'F5', 'casino', {}), ('b_sakuramachi_senbon', 'F2', 'casino', {}),
    ('b_sakuramachi_denki', 'F7', 'fan_stall', {'time': [*M, 'prime']}), ('b_oldport_night_market', 'F7', 'fan_stall', {'time': PL}),
    ('b_under_drain_hall', 'F1', 'black_market', {}), ('b_under_bookstreet', 'F2', 'black_market', {}),
    ('b_kabuki42_mid_south', 'F3', 'arena', {}), ('b_kabuki42_upper', 'F3', 'theater', {}),
    ('b_hive_atrium', 'F1', 'fixer_shop', {'time': ['dawn', 'morning', 'noon', 'prime', 'late']}),   # 0ih：阿蓮雜貨跟著阿蓮的日程
]
ENTRANCE_SHOPS = [('b_kabuki42_mid_south', 'F3'), ('b_oldport_warehouse', 'F7'), ('b_kabuki42_upper', 'F3')]


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def reach(sheet):
    lay, (w, h) = sheet['layout'], sheet['size']
    es = [tuple(c['at']) for c in sheet['cells'] if c['mark'] == 'E']
    seen, q = set(es), deque(es)
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = x + dx, y + dy
            if 0 <= a < w and 0 <= b < h and (a, b) not in seen and lay[b][a] in '.E':
                seen.add((a, b))
                q.append((a, b))
    return {(x, y) for x, y in seen if lay[y][x] == '.'}


class Templates(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.maps = {m['id']: m for m in load('special_map.json')}
        cls.src = load('special_map.src.json')

    def test_eighteen(self):
        self.assertEqual(sum(1 for i in self.maps if i.startswith('map_fac_') and not i.startswith('map_fac_p_')), 18)   # map_fac_p_ 是 0r-6 的名店
        self.assertEqual(set(TEMPLATES) - set(self.maps), set())

    def test_each(self):
        for mid, (size, indoor, _) in TEMPLATES.items():
            with self.subTest(mid):
                m = self.maps[mid]
                self.assertEqual(m['kind'], 'facility')
                self.assertEqual(m['size'], size)
                self.assertIs(m['indoor'], indoor)
                self.assertEqual(len(m['sheets']), 1)
                sh = m['sheets'][0]
                self.assertEqual(sh['size'], size)
                self.assertEqual([len(r) for r in sh['layout']], [size[0]] * size[1])
                chars = {c for r in sh['layout'] for c in r}
                self.assertTrue(chars <= set('#.oNE'), chars)   # 沒有 F、X 與委託副本的標記
                ns = [c for c in sh['cells'] if c['mark'] == 'N']
                es = [c for c in sh['cells'] if c['mark'] == 'E']
                self.assertEqual(len(ns), 1)
                self.assertEqual(ns[0].get('post'), 'host')
                self.assertGreaterEqual(len(es), 1)
                for e in es:
                    x, y = e['at']
                    self.assertTrue(x in (0, size[0] - 1) or y in (0, size[1] - 1), 'E 在外牆上')
                    self.assertEqual(sh['layout'][y][x], 'E')
                nx, ny = ns[0]['at']
                self.assertEqual(sh['layout'][ny][nx], 'N')
                st = reach(sh)
                self.assertGreaterEqual(len(st), 3)
                self.assertTrue(any((nx + dx, ny + dy) in st for dx in (-1, 0, 1) for dy in (-1, 0, 1)), 'N 旁邊走得到')
                floor = {(x, y) for y, r in enumerate(sh['layout']) for x, c in enumerate(r) if c == '.'}
                self.assertEqual(floor - st, set(), '每一格地板都走得到')

    def test_source(self):
        for mid in TEMPLATES:
            s = self.src[mid]
            self.assertEqual(s['doc'], 'docs/content/FACILITY_LAYOUTS.md')
            self.assertGreater(s['line'], 0)


class Types(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.types = {t['id']: t for t in load('facility_type.json')}

    def test_map_and_staff(self):
        n = 0
        for mid, (_, _, ts) in TEMPLATES.items():
            for t, staff in ts.items():
                n += 1
                self.assertEqual(self.types[t].get('map'), mid, t)
                self.assertEqual(self.types[t].get('staff'), staff, t)
        for t, staff in BUILTIN.items():
            n += 1
            self.assertIs(self.types[t].get('map'), True, t)
            self.assertEqual(self.types[t].get('staff'), staff, t)
        self.assertEqual(n, 44)   # v0.1.8 C1：拿掉沒有擺在任何地方的骨場；0if：多 adult_shop（成人用品店）；0ll-B：多 clinic_unlicensed、clinic_black；fix-v016：多 basement、livehouse
        for t in NO_MAP:
            self.assertNotIn('map', self.types[t], t)
            self.assertNotIn('staff', self.types[t], t)
        self.assertEqual(sum(1 for t in self.types.values() if 'map' in t), 44)

    def test_hours(self):
        got = {k: t['hours'] for k, t in self.types.items() if 'hours' in t}
        self.assertEqual(set(got), set(HOURS))
        for k, h in HOURS.items():
            self.assertEqual(got[k], h, k)
        self.assertEqual(got['fan_stall'].get('weekday'), [5])
        self.assertNotIn('clinic', got)   # 正規診所有夜間急診，全天
        self.assertNotIn('clinic_unlicensed', got)   # 無照、黑診所的夜晚開放寫在個別的店（16.6 的表），種類本身不寫營業時段
        self.assertNotIn('clinic_black', got)


class Blocks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.blocks = {b['id']: b for b in load('block.json')}

    def test_open(self):
        for b, m, ty, op in OPEN:
            f = self.blocks[b]['facilities'][m]
            self.assertEqual(f['type'], ty, (b, m))
            self.assertEqual(f['open'], op, (b, m))
        # 網內的區（inner_sea）的街區另由 sea_fixed.py 寫 open: {}（網內的店不打烊，0ct），不在 16.6 的表裡
        have = [(b['id'], m) for b in self.blocks.values() for m, f in b.get('facilities', {}).items() if 'open' in f and b['district'] != 'inner_sea']
        self.assertEqual(len(have), 26)   # v0.1.8 C1：撈貨攤 +1；fix-long T2-33：洗錢攤與兌換攤 +2；0gh：熔爐的軍火檯 +1；0ih：阿蓮雜貨 +1
        net = [(b['id'], m, f['open']) for b in self.blocks.values() for m, f in b.get('facilities', {}).items() if 'open' in f and b['district'] == 'inner_sea']
        self.assertEqual(net, [('b_avenue_port', 'F3', {})])
        self.assertEqual(set(have), {(b, m) for b, m, _, _ in OPEN})

    def test_no_map(self):
        for b, m in ENTRANCE_SHOPS:
            self.assertIs(self.blocks[b]['facilities'][m]['map'], False)
        have = [(b['id'], m) for b in self.blocks.values() for m, f in b.get('facilities', {}).items() if f.get('map') is False]
        self.assertEqual(sorted(have), sorted(ENTRANCE_SHOPS))

    def test_no_bgm(self):
        self.assertFalse([1 for b in self.blocks.values() for f in b.get('facilities', {}).values() if 'bgm' in f])


class Rerun(unittest.TestCase):
    def tmp(self):
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        out = os.path.join(d, 'out')
        shutil.copytree(OUT, out, ignore=shutil.ignore_patterns('*.pack.json'))
        return d, out

    def test_same_twice(self):
        d, out = self.tmp()
        snap = []
        for _ in range(2):
            self.assertEqual(facility_rooms.main(['--out', out]), 0)
            # build_all 在 facility_rooms 之後跑 facility_carry.py（0gs：規則包的功能欄），最後跑 sea_fixed.py（0cr）：它補 facility_type 的 dive、reef_chart 與網內的街區，這裡照同一個順序
            self.assertEqual(facility_carry.main(['--out', out]), 0)
            self.assertEqual(sea_fixed.main(['--out', out]), 0)
            snap.append({n: open(os.path.join(out, n), 'rb').read() for n in ('special_map.json', 'special_map.src.json', 'facility_type.json', 'block.json', 'facility_rooms.unresolved.json')})
        self.assertEqual(snap[0], snap[1])
        # 也和 build_all 跑完留下的一樣
        for n in ('special_map.json', 'facility_type.json', 'block.json'):
            self.assertEqual(snap[0][n], open(os.path.join(OUT, n), 'rb').read(), n)

    def test_bad_row_not_written(self):
        d, out = self.tmp()
        for rel in ('docs/world/SITES.md', 'docs/content/FACILITY_LAYOUTS.md'):
            os.makedirs(os.path.dirname(os.path.join(d, rel)), exist_ok=True)
            shutil.copy(os.path.join(ROOT, rel), os.path.join(d, rel))
        p = os.path.join(d, 'docs/world/SITES.md')
        text = open(p, encoding='utf-8').read()
        a = '| dawn, morning, noon, afternoon, prime | — | 清晨～黃金時段 |'
        self.assertIn(a, text)
        text = text.replace(a, '| dawn, mornig, noon, afternoon, prime | — | 清晨～黃金時段 |', 1)
        open(p, 'w', encoding='utf-8').write(text)
        r = facility_rooms.convert(root=d, out=out)
        bad = [u for u in r['unresolved'] if u['kind'] == 'facility_type' and u['id'] == 'pharmacy']
        self.assertTrue(bad and bad[0]['hold'])
        self.assertNotIn('hours', {t['id']: t for t in r['types']}['pharmacy'])
        self.assertIn('hours', {t['id']: t for t in r['types']}['diner'])

    def test_bad_layout_not_in_pack(self):
        d, out = self.tmp()
        for rel in ('docs/world/SITES.md', 'docs/content/FACILITY_LAYOUTS.md'):
            os.makedirs(os.path.dirname(os.path.join(d, rel)), exist_ok=True)
            shutil.copy(os.path.join(ROOT, rel), os.path.join(d, rel))
        p = os.path.join(d, 'docs/content/FACILITY_LAYOUTS.md')
        text = open(p, encoding='utf-8').read()
        self.assertIn(' 1 #oo.oo.N#', text)
        text = text.replace(' 1 #oo.oo.N#', ' 1 #oo.oo.F#', 1)   # 畫了 F、少了 N
        open(p, 'w', encoding='utf-8').write(text)
        r = facility_rooms.convert(root=d, out=out)
        self.assertNotIn('map_fac_shop', {e['id'] for e in r['templates']})
        self.assertTrue([u for u in r['unresolved'] if u['id'] == 'map_fac_shop' and u['hold']])
        self.assertNotIn('map', {t['id']: t for t in r['types']}['pharmacy'])   # 範本沒進包，種類也不寫 map


if __name__ == '__main__':
    unittest.main()

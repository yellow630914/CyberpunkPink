"""IMP-61：正式世界的家具（docs/content/FURNITURE.md → item.furniture、shop.fixed；待修清單 0y）。

每種功能至少一件、每件有價錢與出處、每件至少一間現有的店固定上架、儲物與保險箱寫了 storage、等級跟著價格分帶；
商店種類 furniture_store、furniture_store_cash 與賣家具的市場攤販都收 furniture。
dev/work/IMP-61.md。要先跑過 tools/import/build_all.py（讀 out/）。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'import', 'out')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'import'))

import furniture  # noqa: E402

FUNCS = ['bed', 'workbench', 'surgery', 'netpod', 'stream', 'storage', 'safe', 'restraint', 'mechrack', 'kitchen', 'seat', 'decor', 'charger', 'tank']


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def funcs_of(it):
    f = it['furniture']['function']
    return f if isinstance(f, list) else [f]


class Furniture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = [e for e in load('item.json') if 'furniture' in e]
        cls.src = load('item.src.json')
        cls.shops = load('shop.json')
        cls.shop_src = load('shop.src.json')
        cls.types = {t['id']: t for t in load('shop_type.json')}

    def test_every_function_has_a_piece(self):
        have = {f for it in self.items for f in funcs_of(it)}
        self.assertEqual([f for f in FUNCS if f not in have], [], '每種功能至少一件')
        self.assertTrue({f for it in self.items for f in funcs_of(it)} <= set(FUNCS))

    def test_fields(self):
        ids = [e['id'] for e in self.items]
        self.assertEqual(len(ids), len(set(ids)))
        for it in self.items:
            fu = it['furniture']
            self.assertEqual(it['category'], 'misc', it['id'])
            self.assertEqual(it['trade_category'], 'furniture', it['id'])
            self.assertIn('furniture', it['tags'], it['id'])
            self.assertIsInstance(it['price'], int, it['id'])
            self.assertEqual(it['grade'], furniture.grade_of(it['price']), it['id'])
            w, h = fu['size']
            self.assertTrue(1 <= w <= 12 and 1 <= h <= 12, it['id'])
            if 'bed' in funcs_of(it):
                self.assertGreaterEqual(fu.get('beds', 0), 1, f'{it["id"]} 是床卻沒有床位')
            if set(funcs_of(it)) & {'storage', 'safe'}:
                self.assertGreaterEqual(fu.get('storage', 0), 1, f'{it["id"]} 儲物要寫 storage')
            self.assertIn(it['id'], self.src, it['id'])
            s = self.src[it['id']]
            self.assertEqual(s['doc'], 'docs/content/FURNITURE.md')
            self.assertTrue(s['section'] and s['line'] > 0, it['id'])

    def test_doc_values_for_spec_rows(self):
        """DOWNTIME 7.5、7.7 表上有的數字照表。"""
        by = {e['id']: e for e in self.items}
        want = {
            'fu_mattress': (40, 0), 'fu_capsule': (300, 1), 'fu_futon': (500, 2), 'fu_doublebed': (600, 2), 'fu_waterbed': (1500, 3), 'fu_fourposter': (8000, 5),
            'fu_sofa': (500, 2), 'fu_window': (400, 2), 'fu_plant': (200, 2), 'fu_plant_fake': (30, 1), 'fu_idol_wall': (150, 1), 'fu_neon': (120, 1),
            'fu_kitchen': (800, 1), 'fu_workbench': (3000, 0), 'fu_surgery': (6000, 0), 'fu_mechrack': (12000, 0), 'fu_tank': (5000, 0), 'fu_netpod': (4000, 1),
            'fu_streamdesk': (1500, 0), 'fu_charger': (300, 0), 'fu_restraint': (800, 0),
            'fu_box': (40, 0), 'fu_wardrobe': (180, 1), 'fu_locker': (400, 0), 'fu_shelf': (600, 0), 'fu_safe': (1500, 0),
        }
        for i, (price, comfort) in want.items():
            self.assertEqual((by[i]['price'], by[i]['furniture']['comfort']), (price, comfort), i)
        self.assertEqual(by['fu_mechrack']['furniture']['rooms'], ['garage'])
        self.assertEqual(by['fu_shelf']['furniture']['rooms'], ['store'])
        self.assertEqual([by[i]['furniture']['storage'] for i in ('fu_box', 'fu_wardrobe', 'fu_locker', 'fu_shelf', 'fu_safe')], [12, 20, 30, 50, 6])
        self.assertEqual(by['fu_mattress']['furniture']['size'], [1, 2])
        self.assertEqual(by['fu_doublebed']['furniture']['size'], [2, 2])
        self.assertEqual(by['fu_mechrack']['furniture']['size'], [3, 2])

    def test_every_piece_is_sold(self):
        """每件至少有一間現有的店固定上架（shop.fixed）；店的種類收得了家具以外也行（fixed 不看種類），但店要存在。"""
        shop_ids = {s['id'] for s in self.shops}
        sold = {}
        for s in self.shops:
            for i in s.get('fixed', []):
                sold.setdefault(i, []).append(s['id'])
        for it in self.items:
            self.assertTrue(sold.get(it['id']), f'{it["id"]} 沒有店賣')
            for sid in sold[it['id']]:
                self.assertIn(sid, shop_ids)
                self.assertIn('fixed_furniture', self.shop_src[sid], sid)

    def test_a_bed_is_sold_somewhere_cheap(self):
        """正式包買得到床：至少一張床在市場攤販的貨架（固定上架，價格不超過 100）。"""
        beds = {e['id'] for e in self.items if 'bed' in funcs_of(e) and e['price'] <= 100}
        hit = [s['id'] for s in self.shops if self.types[s['type']]['id'] == 'market_stall' and beds & set(s.get('fixed', []))]
        self.assertTrue(hit, '市場攤販沒有固定賣便宜的床')

    def test_shop_types_take_furniture(self):
        for t in ('furniture_store', 'furniture_store_cash', 'market_stall', 'platform_market'):
            self.assertIn('furniture', self.types[t]['catalog'], t)
        # 1 級（價格 ≤ 600）的家具進得了市場攤販的商品池（grade_max 1）
        cheap = [e for e in self.items if e['grade'] <= self.types['market_stall']['grade_max']]
        self.assertTrue(cheap)

    def test_no_starting_furniture(self):
        """出身的白給（kit_free）裡沒有家具：白給只收物品與 SKIN（進背包）；開局送的床走 start_furniture（FIX-start-bed，dev/adr/0083），擺在家裡。"""
        fids = {e['id'] for e in self.items}
        for o in load('origin.json'):
            for k, v in o.items():
                if k == 'kit_free' or k.startswith('kit'):
                    ids = {x if isinstance(x, str) else x.get('id') for x in (v if isinstance(v, list) else [])}
                    self.assertFalse(ids & fids, f'{o["id"]}.{k}')

    def test_unresolved_empty(self):
        u = load('furniture.unresolved.json')
        self.assertEqual(u['unresolved'], [])


if __name__ == '__main__':
    unittest.main()

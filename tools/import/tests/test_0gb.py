"""0gb：店裡買不到消耗品（dev/work/0gb-consumables.md）。
來源：TRADE 2、4.1；LIFE 1.1；SITES 16.2；dict/shop_places.json 的 staples 與 cash_variants；consumables.py 的 trade_category；facility.py 的診所欄位。
不變式：(待編號)——食物、日用品、藥的貿易類別對得上商店的 catalog；每間超商、藥局、市場攤販、槍店有固定上架的基本款；診所的設施種類帶 clinic.grade。
讀 out/（build_all.py 的產出）；沒跑過就略過。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import consumables  # noqa: E402
import facility  # noqa: E402

OUT = os.path.join(IMPORT, 'out')


def _j(name):
    p = os.path.join(OUT, name)
    if not os.path.exists(p):
        raise unittest.SkipTest(f'還沒跑 build_all（缺 out/{name}）')
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def _by_id(name):
    return {e['id']: e for e in _j(name)}


MEDICINE = ['it_medgel_1', 'it_medgel_2', 'it_medgel_3', 'it_medgel_4', 'it_coolant_1', 'it_coolant_2', 'it_coolant_3', 'it_coolant_4',
            'it_stop_bleed', 'it_wake_up', 'tool_medkit_1', 'tool_medkit_2', 'tool_medkit_3']
DAILY = ['it_zip_tie', 'it_smoke_1', 'it_smoke_2', 'it_smoke_3', 'it_headlamp', 'it_burner_phone']
FOOD = ['it_street_noodles', 'it_ration_day', 'it_peachshop_bento', 'it_soda_can', 'it_beer_can']


class TestTradeCategory(unittest.TestCase):
    def test_table(self):
        for i in MEDICINE:
            self.assertEqual(consumables.ENTRIES[i]['trade_category'], 'medicine', i)
        for i in DAILY:
            self.assertEqual(consumables.ENTRIES[i]['trade_category'], 'daily', i)
        for i in FOOD:
            self.assertEqual(consumables.ENTRIES[i]['trade_category'], 'food', i)

    def test_output(self):
        it = _by_id('item.json')
        for ids, cat in ((MEDICINE, 'medicine'), (DAILY, 'daily'), (FOOD, 'food')):
            for i in ids:
                self.assertEqual(it[i].get('trade_category'), cat, i)
        self.assertNotIn('trade_category', it['it_real_food'])   # 真的食物是奢侈品（TRADE 4.1），這一批不動
        self.assertNotIn('trade_category', it['it_frag_grenade_1'])

    def test_catalog_tokens_match_items(self):
        """每個商店種類的 catalog 字（貿易類別或物品類別）至少對得上一件有定價的東西：food、daily、medicine 不再是空的。"""
        it = _j('item.json')
        for t in _j('shop_type.json'):
            for tok in t['catalog']:
                if tok not in ('food', 'daily', 'medicine', 'consumable', 'drug', 'ammo', 'tool', 'misc', 'furniture'):
                    continue   # 武器、護甲、義體是設計圖做的成品、零件另有來源（成品進池），不在 item.json
                hit = [i for i in it if i.get('price') and (i.get('category') == tok or i.get('trade_category') == tok or tok in i.get('tags', []))]
                self.assertTrue(hit, f'{t["id"]} 的 catalog「{tok}」對不上任何有定價的物品')


class TestShops(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.shops = _j('shop.json')
        cls.types = _by_id('shop_type.json')
        cls.items = _by_id('item.json')

    def base(self, s):
        return {'convenience_store_cash': 'convenience_store', 'pharmacy_cash': 'pharmacy', 'gun_shop_cash': 'gun_shop'}.get(s['type'], s['type'])

    def test_staples_everywhere(self):
        want = {'convenience_store': ['it_medgel_1', 'it_zip_tie', 'it_smoke_1', 'it_burner_phone'],
                'pharmacy': ['tool_medkit_1', 'tool_medkit_2', 'it_medgel_1'],
                'market_stall': ['tool_medkit_1', 'it_medgel_1', 'it_zip_tie', 'it_smoke_1', 'it_street_noodles'],
                'gun_shop': ['ammo_ap_round', 'ammo_hollow_point', 'ammo_neural_round', 'ammo_em_round', 'ammo_incendiary_round']}
        seen = {k: 0 for k in want}
        for s in self.shops:
            b = self.base(s)
            if b in want:
                seen[b] += 1
                for i in want[b]:
                    self.assertIn(i, s.get('fixed', []), f'{s["id"]} 缺基本款 {i}')
        for k, n in seen.items():
            self.assertGreater(n, 0, k)
        self.assertEqual(seen['gun_shop'], 4)

    def test_staples_are_priced_and_legal_for_shop(self):
        for s in self.shops:
            for i in s.get('fixed', []):
                if i.startswith('fu_'):
                    continue
                self.assertTrue(self.items[i].get('price'), f'{s["id"]} 的 {i} 沒有定價')
            if self.base(s) in ('convenience_store', 'pharmacy', 'market_stall'):
                for i in s['fixed']:
                    if not i.startswith('fu_'):
                        self.assertNotIn(self.items[i].get('legal'), ('banned', 'register'), f'{s["id"]} 的基本款 {i} 不是自由或許可')

    def test_gun_shop_products_and_no_honey_round(self):
        for s in self.shops:
            if self.base(s) == 'gun_shop':
                self.assertIn('wpn_pump_shotgun_street', s['fixed_products'])
                self.assertIn('arm_body_armor_1', s['fixed_products'])
                self.assertNotIn('ammo_honey_round', s['fixed'])   # 蜜彈違禁
        bp = _by_id('blueprint.json')
        for i in ('wpn_m1_issue_pistol', 'wpn_pump_shotgun_street', 'wpn_homemade_neural_gun_v1', 'wpn_baton_m1', 'wpn_willow_saber_novice', 'arm_body_armor_1'):
            self.assertIn(i, bp)

    def test_cash_variants(self):
        by = {s['id']: s for s in self.shops}
        for sid in ('s_kabuki42_mid_south_f8', 's_kabuki42_lower_f7', 's_oldport_container_city_f5'):
            self.assertEqual(by[sid]['type'], 'convenience_store_cash', sid)
        self.assertEqual(by['s_kabuki42_hotel_slope_f3']['type'], 'pharmacy_cash')
        # 其他區照表不收現金
        for sid in ('s_hive_atrium_f2', 's_rustbelt_factory_town_f8'):
            self.assertEqual(by[sid]['type'], 'convenience_store', sid)
        self.assertIs(self.types['convenience_store_cash']['cash'], True)
        self.assertIs(self.types['pharmacy_cash']['cash'], True)
        self.assertIs(self.types['pharmacy_cash']['scan_registered'], True)
        self.assertIs(self.types['convenience_store']['cash'], False)
        # 市場攤販收現金（開局現金買日用品的主要去處）
        self.assertIs(self.types['market_stall']['cash'], True)

    def test_black_market_sells_consumables(self):
        cat = self.types['black_market']['catalog']
        for tok in ('consumable', 'medicine'):
            self.assertIn(tok, cat)
        self.assertEqual(self.types['black_market']['cash'], 'only')


class TestClinic(unittest.TestCase):
    def test_facility_py_reads_the_annotation(self):
        r = facility.convert()
        c = next(e for e in r['entries'] if e['id'] == 'clinic')
        self.assertEqual(c['clinic'], {'grade': 'clinic'})
        self.assertEqual(c['sleep'], {'rate': 0.6, 'cost': 50, 'treated': True})

    def test_output(self):
        ft = _by_id('facility_type.json')
        self.assertEqual(ft['clinic']['clinic'], {'grade': 'clinic'})
        self.assertEqual(ft['clinic']['sleep'], {'rate': 0.6, 'cost': 50, 'treated': True})
        # 引擎規則包那一筆有的，正式包這一筆也要有（不能再少欄位）
        eng = os.path.join(IMPORT, '..', '..', 'engine', 'data', 'rules', 'facility_types.json')
        with open(eng, encoding='utf-8') as f:
            rules = {e['id']: e for e in json.load(f)}
        self.assertEqual(ft['clinic']['clinic'], rules['clinic']['clinic'])
        self.assertEqual(ft['clinic']['sleep'], rules['clinic']['sleep'])


if __name__ == '__main__':
    unittest.main()

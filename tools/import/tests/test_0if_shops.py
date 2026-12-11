"""0if 項 5（0eo）、項 6（0ep）：成人用品店有店種類與店、固定上架成人道具基本款；服飾店固定上架頸飾。
來源：docs/world/SITES.md 旅館坡與 16.1；docs/systems/TRADE.md 2 節；ITEMS 7.2、7.3 節；dict/shop_types.json、shop_places.json、facility_names.json。"""
import json
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'out')


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


class TestAdultShop(unittest.TestCase):
    def test_facility_slope_f4_is_adult_shop(self):
        slope = next(b for b in load('block.json') if b['id'] == 'b_kabuki42_hotel_slope')
        self.assertEqual(slope['facilities']['F4'], {'type': 'adult_shop', 'name': '成人用品店'})
        ft = next(f for f in load('facility_type.json') if f['id'] == 'adult_shop')
        self.assertIn('buy', ft['functions'])

    def test_shop_type_sells_toys(self):
        t = next(t for t in load('shop_type.json') if t['id'] == 'adult_shop')
        self.assertEqual(t['catalog'], ['toy'])
        self.assertEqual(t['buys'], [])
        self.assertEqual(t['grade_max'], 3)
        self.assertIs(t['cash'], True)

    def test_shop_and_staples(self):
        shops = [s for s in load('shop.json') if s['type'] == 'adult_shop']
        self.assertEqual([s['id'] for s in shops], ['s_kabuki42_hotel_slope_f4'])
        s = shops[0]
        self.assertEqual((s['block'], s['facility']), ('b_kabuki42_hotel_slope', 'F4'))
        items = {i['id']: i for i in load('item.json')}
        self.assertIn('it_toy_eye_mask', s['fixed'])
        self.assertIn('it_toy_vibrating_egg', s['fixed'])
        for i in s['fixed']:
            self.assertEqual(items[i]['category'], 'toy', i)
            self.assertTrue(items[i].get('price'), i)
            self.assertTrue(items[i].get('scene'), i)


class TestNeckAccessories(unittest.TestCase):
    def test_apparel_shops_fix_neck_accessories(self):
        items = {i['id']: i for i in load('item.json')}
        shops = [s for s in load('shop.json') if s['type'].startswith('apparel_shop')]
        self.assertEqual(len(shops), 3)
        for s in shops:
            neck = [i for i in s.get('fixed', []) if 'acc:neck' in (items[i].get('tags') or [])]
            self.assertEqual(len(neck), 5, s['id'])
            for i in neck:
                self.assertEqual(items[i]['category'], 'accessory', i)


if __name__ == '__main__':
    unittest.main()

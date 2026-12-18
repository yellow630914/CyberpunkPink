"""0ku-QH：快駭程式上架。dict/shop_places.json 的 quickhacks → shop.fixed_quickhacks（world_trade.py）。
來源：docs/systems/TRADE.md 2 節與『快駭程式上架』；ITEMS 11.9 節；使用者 2026-12-18。"""
import json
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
OUT = os.path.join(IMPORT, 'out')


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def dict_(name):
    with open(os.path.join(IMPORT, 'dict', name), encoding='utf-8') as f:
        return json.load(f)


class TestQuickhackShops(unittest.TestCase):
    def setUp(self):
        self.qh = {q['id']: q for q in load('quickhack.json')}
        self.shops = {s['id']: s for s in load('shop.json')}
        self.rows = {k: v for k, v in dict_('shop_places.json')['quickhacks'].items() if not k.startswith('_')}

    def test_every_dict_row_becomes_fixed_quickhacks(self):
        for key, row in self.rows.items():
            block, fac = key.split('/')
            sid = f's_{block[2:]}_{fac.lower()}'
            self.assertIn(sid, self.shops, key)
            self.assertEqual(self.shops[sid]['fixed_quickhacks'], row['fixed'], key)
            self.assertTrue(row['basis'], key)

    def test_all_quickhacks_on_some_shelf_and_priced(self):
        sold = {q for s in self.shops.values() for q in s.get('fixed_quickhacks', [])}
        self.assertEqual(sold, set(self.qh))
        for q in sold:
            p = self.qh[q]['price']
            self.assertTrue((p[0] if isinstance(p, list) else p) > 0, q)

    def test_public_shops_skip_banned(self):
        for sid in ('s_sakuramachi_denki_f1', 's_sakuramachi_denki_f2'):
            self.assertIn(self.shops[sid]['type'], ('maker_direct', 'electronics_row'))
            for q in self.shops[sid]['fixed_quickhacks']:
                lg = self.qh[q]['legal']
                self.assertNotEqual(lg[0] if isinstance(lg, list) else lg, 'banned', f'{sid}/{q}')

    def test_other_shops_have_no_field(self):
        for s in self.shops.values():
            if s['id'] not in {f's_{k.split("/")[0][2:]}_{k.split("/")[1].lower()}' for k in self.rows}:
                self.assertNotIn('fixed_quickhacks', s, s['id'])


if __name__ == '__main__':
    unittest.main()

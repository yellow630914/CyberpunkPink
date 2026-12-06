"""IMP-45：設計圖的型係數 price_mult、甲板的 deck 欄、企業牌子的 available（dev/work/IMP-45.md）。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import blueprint_extra  # noqa: E402
import legacy_copy  # noqa: E402

OUT = os.path.join(legacy_copy.HERE, 'out')
PACK = os.path.join(OUT, 'all.pack.json')
SMG_SHOTGUN = ('smg', 'shotgun')
HEAVY_CLASSES = ('rifle', 'sniper', 'lmg', 'heavy')


class Imp45(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not os.path.exists(PACK):
            raise unittest.SkipTest('總包還沒建（先跑 build_all.py）')
        with open(PACK, encoding='utf-8') as f:
            cls.content = json.load(f)['content']
        cls.bps = cls.content['blueprint']
        with open(os.path.join(OUT, 'blueprint.src.json'), encoding='utf-8') as f:
            cls.src = json.load(f)

    def test_price_mult_by_rule(self):
        for b in self.bps:
            want = None
            if b['kind'] == 'weapon':
                want = 1.5 if b['class'] in SMG_SHOTGUN else (2.8 if b['class'] in HEAVY_CLASSES else None)
            elif b['kind'] == 'armor':
                want = 1.5 if b.get('armor') == 1 else None
            else:
                if 'deck' in b and b['grade'] >= 3:
                    want = 1.75
                elif b['slot'] == 'eye':
                    want = 1.4
            self.assertEqual(b.get('price_mult'), want, b['id'])

    def test_price_mult_has_source(self):
        for b in self.bps:
            if 'price_mult' in b:
                self.assertEqual(self.src[b['id']]['extra']['price_mult']['section'], blueprint_extra.PRICE_MULT_SECTION, b['id'])

    def test_deck_designs(self):
        decks = {b['id']: b['deck'] for b in self.bps if 'deck' in b}
        self.assertEqual(decks['cyb_starter_deck_100'], {'slots': 3, 'firewall': 10, 'cooling': 1})
        self.assertEqual(decks['cyb_starter_deck_200'], {'slots': 4, 'firewall': 12, 'cooling': 1})
        self.assertEqual(decks['cyb_starter_deck_300'], {'slots': 5, 'firewall': 12, 'cooling': 1})
        self.assertEqual(decks['cyb_deepwater_deck_midnight'], {'slots': 5, 'firewall': 14})
        self.assertEqual(decks['cyb_sanctum_deck_grace'], {'slots': 6, 'firewall': 12})
        self.assertEqual(decks['cyb_no_trace'], {'slots': 6, 'firewall': 14})   # 「構裝槽 +1，共 6；防火牆 +2，共 14」
        for sid in ('cyb_starter_deck_', 'cyb_deepwater_deck_', 'cyb_sanctum_deck_'):
            self.assertTrue(any(i.startswith(sid) for i in decks), sid)
        self.assertEqual(len(decks), 11)

    def test_available_corp_brands(self):
        corps = next(o for o in self.content['origin'] if o['id'] == 'corp')['favor']['choose_one']
        self.assertEqual(sorted(blueprint_extra.CORPS), sorted(corps))
        for b in self.bps:
            if b['brand'] in blueprint_extra.CORPS and b['brand'] not in blueprint_extra.OPEN_CORPS:
                self.assertEqual(b['available'], {'origins': ['corp'], 'faction': b['brand']}, b['id'])
            else:
                self.assertNotIn('available', b, b['id'])
            if 'available' in b:
                self.assertIn('available', self.src[b['id']]['extra'])

    def test_suggested_available_to_their_origin(self):
        """建議組合裡的設計圖，這個出身都選得到。"""
        by = {b['id']: b for b in self.bps}
        for o in self.content['origin']:
            for e in o['suggested']['gear']:
                a = by.get(e['id'], {}).get('available')
                if a:
                    self.assertIn(o['id'], a['origins'], f"{o['id']}：{e['id']}")
                    self.assertIn(a['faction'], o['favor']['choose_one'])

    def test_starter_deck_in_suggested(self):
        for oid in ('hive', 'oldport', 'sakura', 'under'):
            o = next(x for x in self.content['origin'] if x['id'] == oid)
            self.assertEqual(o['suggested']['gear'][-1]['id'], 'cyb_starter_deck_100', oid)
            self.assertEqual(o['suggested']['bridge'], 'cyb_hive_generic_100', oid)

    def test_jury_bridge_v2_software(self):
        with open(os.path.join(OUT, 'blueprint.stock.json'), encoding='utf-8') as f:
            st = json.load(f)['stock']
        self.assertEqual(st['cyb_jury_bridge_v2']['software'], 'part_dice_v2')


if __name__ == '__main__':
    unittest.main()

"""IMP-41：出身的 kit_free、suggested（CHARACTER 2.2 節）進總包（dev/work/IMP-41.md）。"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import legacy_copy  # noqa: E402
import stock  # noqa: E402

PACK = os.path.join(legacy_copy.HERE, 'out', 'all.pack.json')
NEED_SLOTS = ('upper', 'lower', 'shoes')


def slots_of(item: dict) -> set:
    """服裝的欄位：照 ITEMS 7.1 節 desc 開頭的詞（連身衣物佔上身與下身）。"""
    head = re.split('[，。]', item['desc'])[0]
    return {'上身衣物': {'upper'}, '下身衣物': {'lower'}, '連身衣物': {'upper', 'lower'}, '鞋': {'shoes'}}.get(head, set())


class OriginKits(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.origins = legacy_copy.convert()['origin'][0]
        cls.kits = legacy_copy.parse_kits()
        if not os.path.exists(PACK):
            raise unittest.SkipTest('總包還沒建（先跑 build_all.py）')
        with open(PACK, encoding='utf-8') as f:
            cls.content = json.load(f)['content']

    def exists(self, id_):
        return any(any(e['id'] == id_ for e in self.content.get(k, [])) for k in ('item', 'blueprint', 'construct', 'skin'))

    def item(self, id_):
        return next((e for e in self.content['item'] if e['id'] == id_), None)

    def test_doc_covers_every_origin(self):
        self.assertEqual({o['name'] for o in self.origins}, set(self.kits))
        self.assertEqual(len(self.origins), 7)

    def test_kit_ids_exist(self):
        for o in self.origins:
            self.assertTrue(o['kit_free'], o['id'])
            for e in o['kit_free'] + o['suggested']['gear']:
                self.assertTrue(self.exists(e['id']), f"{o['id']}: {e['id']}")
                self.assertTrue(1 <= e.get('qty', 1) <= 99)

    def test_kit_has_daily_wear_slots(self):
        for o in self.origins:
            got = set()
            for e in o['kit_free']:
                it = self.item(e['id'])
                if it and it['category'] == 'clothing':
                    got |= slots_of(it)
            self.assertTrue(set(NEED_SLOTS) <= got, f"{o['id']} 缺 {set(NEED_SLOTS) - got}")

    def test_kit_has_board_and_default_skin(self):
        for o in self.origins:
            ids = [e['id'] for e in o['kit_free']]
            self.assertIn('tool_board', ids, o['id'])
            self.assertIn('skin_default_avatar', ids, o['id'])

    def test_kit_not_strong(self):
        """白給的服裝是 I～II 級、不是成人向；整份白給的標價不超過起始的錢（C$1,500）。"""
        for o in self.origins:
            total = 0
            for e in o['kit_free']:
                it = self.item(e['id'])
                if it:
                    total += it.get('price', 0) * e.get('qty', 1)
                    if it['category'] == 'clothing':
                        self.assertLessEqual(it['grade'], 2, e['id'])
                        self.assertFalse(it.get('adult'), e['id'])
                    self.assertNotIn(it['category'], ('weapon', 'ammo', 'drug', 'toy'), e['id'])
            self.assertLessEqual(total, 1500, o['id'])

    def test_suggested_within_points(self):
        for o in self.origins:
            pts = 0
            for e in o['suggested']['gear']:
                x = self.item(e['id']) or next((c for c in self.content['construct'] if c['id'] == e['id']), None)
                if x is None:   # 設計圖（IMP-43）：點數照原廠組合的成品價
                    bp = next((b for b in self.content['blueprint'] if b['id'] == e['id']), None)
                    self.assertIsNotNone(bp, e['id'])
                    parts = {p['id']: p for p in self.content['part']}
                    x = {'price': stock.product_price(bp, bp['stock'], parts)}
                pts += max(1, -(-x.get('price', 0) // 250)) * e.get('qty', 1)
            self.assertLessEqual(pts, 12, o['id'])


if __name__ == '__main__':
    unittest.main()

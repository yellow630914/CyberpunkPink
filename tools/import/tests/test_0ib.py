"""0ib：義體設計圖的功能帳本（cyber_extra.py）、怪癖（quirks.py）、說明對齊實作（desc_align.py）。
來源：dev/work/0ib-items-content.md；ITEMS 3.1 節、CYBERWARE 2.1／4／5 節、CRAFTING 4／5.5 節。
不變式 3130——每張義體設計圖的功能都有欄位或列為引擎缺口；正式包的怪癖不是 0 筆。"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import cyber_extra  # noqa: E402
import desc_align  # noqa: E402
import quirks  # noqa: E402

PACK = os.path.join(os.path.dirname(os.path.dirname(IMPORT)), 'engine', 'packs', 'base', 'pack.json')


def content():
    with open(PACK, encoding='utf-8') as f:
        return json.load(f)['content']


class TestLedger(unittest.TestCase):
    def test_every_cyberware_blueprint_is_in_the_ledger(self):
        ids = {b['id'] for b in content()['blueprint'] if b['id'].startswith('cyb_')}
        led = [i for t, _ in cyber_extra.LEDGER for i in t]
        self.assertEqual(len(ids), 147)
        self.assertEqual(sorted(ids), sorted(set(led)))
        self.assertEqual(len(led), len(set(led)), '同一張設計圖在帳本裡出現兩次')

    def test_ledger_claims_match_the_pack(self):
        bp = {b['id']: b for b in content()['blueprint']}
        for ids, rows in cyber_extra.LEDGER:
            for i in ids:
                self.assertTrue(rows, i)
                for text, how, why in rows:
                    if how.startswith('field:'):
                        self.assertIn(how[6:], bp[i], f'{i}：{text}')
                    else:
                        self.assertIn(how, ('parts', 'plain', 'gap'), i)
                    if how == 'gap':
                        self.assertTrue(why, f'{i}：缺口要寫原因')


class TestQuirks(unittest.TestCase):
    def test_not_zero_and_formal_pack_has_them(self):
        self.assertGreater(len(quirks.ENTRIES), 0)
        self.assertEqual(len(content()['quirk']), len(quirks.ENTRIES))

    def test_prefix_by_kind(self):
        for eid, _n, _d, kind, *_ in quirks.ENTRIES:
            self.assertTrue(eid.startswith({'echo': 'cx_', 'complication': 'cx_', 'flaw': 'cq_', 'quirk': 'uq_'}[kind]), eid)


class TestDescAlign(unittest.TestCase):
    def test_swaps_all_applied(self):
        c = content()
        by = {k: {e['id']: e for e in c[k]} for k in {s[0] for s in desc_align.SWAPS}}   # 0mg：置換表也有物品與構裝
        for kind, eid, old, new, _why in desc_align.SWAPS:
            if old in new:   # 0mg：在原句後面補字的那種，改成看補完的整句在不在
                self.assertIn(new, by[kind][eid]['desc'], eid)
            else:
                self.assertNotIn(old, by[kind][eid]['desc'], eid)

    def test_no_weight_in_clothes_desc(self):
        for i in content()['item']:
            if i['id'].startswith('wear_'):
                self.assertIsNone(re.search(r'(?<!靴：)重量 [+−\-]\d', i.get('desc', '')), i['id'])

    def test_chase_became_flee(self):
        self.assertNotIn('"chase"', json.dumps(content()['part'], ensure_ascii=False))


if __name__ == '__main__':
    unittest.main()

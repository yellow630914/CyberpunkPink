"""0ej：設計圖的 traits（ITEMS 3.1 節表下「設計圖的 `traits`」）與標準義眼的說明（使用者裁決 B）。直接讀設計書 docs/gear/ITEMS.md，不依賴 out/ 與正式包。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import blueprint_desc  # noqa: E402
import items  # noqa: E402


class BlueprintTraitsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = items.convert()
        cls.bps = {e['id']: e for e in cls.c.out['blueprint']}

    def test_only_spotlight_bridges_carry_recording(self):
        got = {bid: e['traits'] for bid, e in self.bps.items() if 'recording' in e.get('traits', [])}   # 武器設計圖另有 unhackable（0km-W8b）、smart（0km-W19）
        self.assertEqual(got, {'cyb_kaleido_spotlight_take_3': ['recording'], 'cyb_kaleido_spotlight_final_take': ['recording']})

    def test_trait_words_are_part_trait_words(self):
        self.assertIn('recording', items.BLUEPRINT_TRAITS)
        # 零件的特性字，加上只有武器設計圖用的 unhackable（0km-W8b）、smart（0km-W19）
        self.assertEqual(set(items.BLUEPRINT_TRAITS), set(items.part_attrs.TRAITS.values()) | {'unhackable', 'smart', 'pull'})

    def test_parse_marker(self):
        row = type('R', (), {'line': 1})()
        self.assertEqual(items.blueprint_traits(self.c, 'x', row, '內建錄影是設計圖的一部分。traits：["recording"]'), ['recording'])
        self.assertEqual(items.blueprint_traits(self.c, 'x', row, '沒有特性'), [])

    def test_standard_eye_desc_has_no_recording(self):
        table = blueprint_desc.read_table(self.c, items.txt)
        for bid in ('cyb_standard_eye_100', 'cyb_standard_eye_200', 'cyb_standard_eye_300'):
            self.assertNotIn('錄', table[bid]['desc'], bid)
            self.assertNotIn('traits', self.bps[bid])


if __name__ == '__main__':
    unittest.main()

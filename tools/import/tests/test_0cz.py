"""0cz：設計圖的說明 desc。直接讀設計書 docs/gear/ITEMS.md 3.6 節，不依賴 out/ 與正式包（dev/work/0cz-blueprint-desc.md）。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import blueprint_desc  # noqa: E402
import items  # noqa: E402


class BlueprintDescTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = items.convert()
        cls.table = blueprint_desc.read_table(cls.c, items.txt)
        cls.ids = {e['id'] for e in cls.c.out['blueprint']}

    def test_every_blueprint_has_desc(self):
        self.assertEqual(len(self.ids), 325)
        self.assertEqual(sorted(self.ids - set(self.table)), [])

    def test_no_unknown_or_duplicate_ids(self):
        self.assertEqual(sorted(set(self.table) - self.ids), [])
        self.assertEqual(self.c.desc_dups, [])

    def test_desc_shape(self):
        for bid, row in self.table.items():
            d = row['desc']
            self.assertTrue(d.endswith('。'), bid)
            self.assertLessEqual(d.count('。'), 2, bid)

    def test_apply_writes_desc_and_src(self):
        import tempfile
        bps = [dict(e) for e in self.c.out['blueprint']]
        src = {e['id']: {} for e in bps}
        with tempfile.TemporaryDirectory() as d:
            rep = blueprint_desc.apply(self.c, items.txt, bps, src, items.DOC, d, {'batch': 0})
        self.assertEqual(rep['寫進 desc 的設計圖'], 325)
        self.assertTrue(all(b['desc'] for b in bps))
        self.assertEqual(src[bps[0]['id']]['desc']['section'], blueprint_desc.SECTION)


if __name__ == '__main__':
    unittest.main()

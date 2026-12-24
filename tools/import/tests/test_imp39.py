"""IMP-39：engine/data 暫定基本世界八種原樣複製（dev/work/IMP-39.md）。"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import legacy_copy  # noqa: E402
import build_all  # noqa: E402

COUNTS = {'ability': 216, 'path': 8, 'origin': 7, 'arena_foe': 12, 'deep_sea': 8, 'maze_table': 2, 'net_site': 1, 'npc_life': 2}


class LegacyCopy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.res = legacy_copy.convert()

    def test_kinds_and_counts(self):
        self.assertEqual(set(self.res), set(COUNTS))
        self.assertNotIn('encounter', self.res)
        for k, n in COUNTS.items():
            self.assertEqual(len(self.res[k][0]), n, k)

    def test_identical_to_engine_data(self):
        for k, (rel, _s) in legacy_copy.SOURCES.items():
            with open(os.path.join(legacy_copy.DATA, rel), encoding='utf-8') as f:
                raw = json.load(f)
            got = self.res[k][0]
            # IMP-41 補了 kit_free、suggested（CHARACTER 2.2 節）；M7-small-16 補了 residence（CHARACTER 2.3 節，開局的住處）；其餘欄位原樣。
            # residence 只進總包、不寫回 engine/data：核心包沒有住處，寫進去核心包會因「查不到住處」擋載入（dev/adr/0072 第三節）
            # start_furniture（開局擺在家裡的家具；FIX-start-bed，CHARACTER 2.3 節）同 residence：只進總包、不寫回 engine/data（engine/data 的 origin 不動）
            # fame（歡場、櫻町的固定豔名；0kq-XB，dict/origin_fame.json）同 residence：CORE_PACK 沒有街區，寫進 engine/data 會讓只載核心包的世界載入失敗
            if k == 'origin':
                got = [{f: v for f, v in e.items() if f not in ('kit_free', 'suggested', 'residence', 'start_furniture', 'start_vehicle', 'fame')} for e in got]
            if k == 'arena_foe':   # 0cs-5C 補了 venues（LEWD_SYSTEM 6.3 的 venues 表）：只進總包、不寫回 engine/data
                got = [{f: v for f, v in e.items() if f != 'venues'} for e in got]
            self.assertEqual(got, raw, k)
            self.assertEqual([e['id'] for e in self.res[k][0]], [e['id'] for e in raw], k)

    def test_ids_unique_and_sourced(self):
        for k, (entries, src) in self.res.items():
            ids = [e['id'] for e in entries]
            self.assertEqual(len(ids), len(set(ids)), k)
            self.assertEqual(set(src), set(ids), k)
            for s in src.values():
                self.assertTrue((s['doc'].startswith('engine/data/') or k in ('origin', 'arena_foe')) and s['section'])

    def test_origin_filled_by_imp41(self):
        for e in self.res['origin'][0]:
            self.assertIn('kit_free', e)
            self.assertIn('suggested', e)

    def test_written_and_composed(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(legacy_copy.main(['--out', d]), 0)
            for k in COUNTS:
                self.assertTrue(os.path.exists(os.path.join(d, k + '.src.json')))
            self.assertIn('legacy_copy.py', [s for s, _ in build_all.STEPS])


if __name__ == '__main__':
    unittest.main()

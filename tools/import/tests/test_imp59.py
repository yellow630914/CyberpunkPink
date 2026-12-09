"""IMP-59：正式包的店面種類（DOWNTIME 7.11）。

只讀 engine/packs/base/pack.json（build_all.py 的產物）與 tools/import/out，不重跑轉換器。
dev/work/IMP-59.md。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
OUT = os.path.join(ROOT, 'tools', 'import', 'out')

import world_shop  # noqa: E402

_PACK = None


def pack():
    global _PACK
    if _PACK is None:
        with open(PACK, encoding='utf-8') as f:
            _PACK = json.load(f)['content']
    return _PACK


class ShopKinds(unittest.TestCase):
    def test_five_kinds_with_source(self):
        rows = pack()['shop_kind']
        self.assertEqual(sorted(r['id'] for r in rows), ['bar', 'clinic', 'doll', 'relay', 'workshop'])
        with open(os.path.join(OUT, 'shop_kind.src.json'), encoding='utf-8') as f:
            src = json.load(f)
        for r in rows:
            self.assertEqual(src[r['id']]['doc'], 'docs/systems/DOWNTIME.md')
            self.assertIn('7.11', src[r['id']]['section'])

    def test_values_follow_the_doc_table(self):
        rows = {r['id']: r for r in pack()['shop_kind']}
        self.assertEqual({k: (v['fitting'], v['base']) for k, v in rows.items()},
                         {'bar': (8000, 600), 'clinic': (15000, 900), 'doll': (20000, 1500), 'relay': (10000, 200), 'workshop': (6000, 500)})
        self.assertEqual(rows['bar']['districts'], ['hive', 'kabuki42', 'sakuramachi', 'oldport'])
        self.assertEqual(rows['clinic']['districts'], ['hive', 'kabuki42', 'oldport'])
        self.assertEqual(rows['doll']['districts'], ['kabuki42'])
        self.assertNotIn('districts', rows['relay'])
        self.assertEqual(rows['workshop']['districts'], ['hive', 'sakuramachi'])
        self.assertEqual(rows['clinic']['manager'], {'skill': 'medicine', 'min': 3})
        self.assertEqual(rows['doll']['check']['skill'], ['negotiate', 'seduce'])

    def test_converter_has_no_mismatch_with_engine_row(self):
        with open(os.path.join(OUT, 'shop_kind.unresolved.json'), encoding='utf-8') as f:
            un = json.load(f)['unresolved']
        self.assertEqual([u for u in un if u['class'] in ('mismatch', 'missing')], [])

    def test_residence_shop_ok(self):
        res = {r['id']: r for r in pack()['residence']}
        # 使用者 2026-12-09 裁決；三級以外的住處不寫
        want = {
            'rs_hive_high_unit': ['bar', 'clinic', 'relay', 'workshop'],
            'rs_kabuki42_lower_flat': ['bar', 'clinic', 'doll', 'relay'],
            'rs_rustbelt_garage': ['workshop', 'relay'],
            'rs_glass_shore_villa': ['relay', 'bar', 'clinic', 'doll'],
        }
        for rid, r in res.items():
            if rid in want:
                self.assertEqual(r['shop_ok'], want[rid], rid)
            else:
                self.assertNotIn('shop_ok', r, rid)
        for r in res.values():
            for k in r.get('shop_ok', []):
                self.assertIn(k, {x['id'] for x in pack()['shop_kind']})

    def test_converter_runs_on_doc(self):
        self.assertEqual(len(world_shop.convert()['entries']), 5)


if __name__ == '__main__':
    unittest.main()

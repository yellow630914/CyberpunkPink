"""M7-small-2 留給轉換器接的驗收測試：部位 id 統一成 DATA 第 1 節（觸手 tentacle、加裝 addon），纏身寫 double: { same_part: true }。

規格：dev/work/M7-small-2.md 第 3.1 節；dev/adr/0057 補記第七、八節；DATA 第 1 節、3.1。
跑法：cd tools/import && python3 pending/test_m7_small_2.py
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import items  # noqa: E402
import night_skills as ns  # noqa: E402
from lib import schema  # noqa: E402

OLD_IDS = ('tentacle_1', 'extra')


class AfterSmall2(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def test_position_part_ids(self):
        self.assertEqual(items.PART_ID['觸手'], ['tentacle'])
        self.assertEqual(items.PART_ID['加裝'], ['addon'])

    def test_night_skill_part_ids(self):
        self.assertEqual(ns.parts_of('觸手 → 對方任兩個部位')[0], ['tentacle'])
        for e in self.r['entries']:
            sc = e.get('scene', {})
            d = sc['double'] if isinstance(sc.get('double'), dict) else {}
            parts = [*sc.get('my_part', []), *d.get('my_part', []), *d.get('their_part', [])]
            if isinstance(sc.get('their_part'), list):
                parts += sc['their_part']
            for old in OLD_IDS:
                self.assertNotIn(old, parts, e['id'])

    def test_entangle_is_two_links_on_one_tentacle(self):
        e = self.by['nt_sense_entangle_3']['scene']
        self.assertEqual(e['my_part'], ['tentacle'])
        self.assertEqual(e['double'], {'same_part': True})
        self.assertGreaterEqual(len(set(e['their_part'])), 2)
        notes = [u['reason'] for u in self.r['unresolved'] if u['id'] == 'nt_sense_entangle_3']
        self.assertFalse(any('要 M7-small-2' in n for n in notes))

    def test_all_pass_schema(self):
        table = schema.load_schema('night_skill')
        for e in self.r['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])

    def test_no_old_ids_in_any_output_text(self):
        text = json.dumps(self.r['entries'], ensure_ascii=False)
        self.assertNotIn('"tentacle_1"', text)


if __name__ == '__main__':
    unittest.main()

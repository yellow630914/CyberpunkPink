"""0di：正式包的設施種類 `arena` 帶回 `arena` 欄位（tools/import/facility.py；dev/work/0di-arena-facility-type.md）。

不依賴 out/：只讀設計書（SITES 16.3 的感官擂台那一列）與規則包（engine/data/rules/facility_types.json）。
"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import facility  # noqa: E402
from lib import schema  # noqa: E402
from tests.helpers import ROOT  # noqa: E402

HEAD = '## 16. 設施總表\n\n### 16.3 睡、吃、玩\n\n| 設施 | id | 功能 | 出現在哪些區 | 營業時段 | 出處 |\n|---|---|---|---|---|---|\n'


def _tmp_doc(rows: str) -> str:
    f = tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8')
    f.write(HEAD + rows)
    f.close()
    return f.name


class Arena(unittest.TestCase):
    def test_arena_has_field_from_doc(self):
        r = facility.convert()
        e = next(x for x in r['entries'] if x['id'] == 'arena')
        self.assertEqual(e['arena'], {'grades': [1, 2, 3]})

    def test_same_as_rules_pack(self):
        with open(os.path.join(ROOT, 'engine', 'data', 'rules', 'facility_types.json'), encoding='utf-8') as f:
            rules = next(x for x in json.load(f) if x['id'] == 'arena')
        e = next(x for x in facility.convert()['entries'] if x['id'] == 'arena')
        self.assertEqual(e['arena'], rules['arena'])

    def test_validates_against_schema(self):
        v = facility.validate(facility.convert())
        self.assertNotIn('arena', v['rejected'])
        self.assertIn('arena', [e['id'] for e in v['entries']])

    def test_only_arena_gets_the_field(self):
        r = facility.convert()
        others = [e['id'] for e in r['entries'] if 'arena' in e]
        self.assertEqual(others, ['arena'])

    def test_parse_from_temp_doc(self):
        p = _tmp_doc('| **擂台** | `ring` | 戰鬥（`arena: { grades: [2, 4] }`）；下注 | 某區 | 夜晚 | x |\n'
                     '| **別的** | `other` | 買 | 某區 | 全天 | x |\n')
        try:
            r = facility.convert(p)
        finally:
            os.unlink(p)
        by = {e['id']: e for e in r['entries']}
        self.assertEqual(by['ring']['arena'], {'grades': [2, 4]})
        self.assertNotIn('arena', by['other'])

    def test_no_marker_no_field(self):
        p = _tmp_doc('| **擂台** | `ring` | 戰鬥；下注 | 某區 | 夜晚 | x |\n')
        try:
            r = facility.convert(p)
        finally:
            os.unlink(p)
        self.assertNotIn('arena', r['entries'][0])


if __name__ == '__main__':
    unittest.main()

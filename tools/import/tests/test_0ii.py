# 不變式 3200、3201（dev/work/0ii-board.md 第三節）。
"""0ii：設施種類的 board 欄位（tools/import/facility.py；dev/work/0ii-board.md）。

SITES 16.4「牆報板與牆報亭」（`notice_board`）轉出 `board: true`；別的種類沒有。正式包（engine/packs/base/pack.json）也看一遍。
不依賴 out/：用 facility.convert()（SITES 16）與已建好的正式包。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import facility  # noqa: E402
from lib import schema  # noqa: E402
from tests.helpers import ROOT  # noqa: E402


class Board(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = facility.convert()
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            cls.pack = json.load(f)['content']

    def test_converter_writes_board_true_for_notice_board_only(self):
        boards = [e['id'] for e in self.r['entries'] if e.get('board')]
        self.assertEqual(boards, ['notice_board'])
        self.assertTrue(all(e['board'] is True for e in self.r['entries'] if 'board' in e))

    def test_board_is_sourced_to_sites_16_4(self):
        s = self.r['src']['notice_board']
        self.assertEqual(s['extra']['board']['doc'], 'docs/world/SITES.md')
        self.assertIn('牆報板', s['extra']['board']['section'])

    def test_board_entry_passes_schema(self):
        table = schema.load_schema('facility_type')
        e = next(x for x in self.r['entries'] if x['id'] == 'notice_board')
        self.assertEqual(schema.check_entry(table, e), [])

    def test_formal_pack_has_a_board_type_and_notice_board_is_it(self):
        types = {t['id']: t for t in self.pack['facility_type']}
        self.assertTrue(any(t.get('board') is True for t in types.values()))
        self.assertIs(types['notice_board'].get('board'), True)
        self.assertEqual([i for i, t in types.items() if t.get('board')], ['notice_board'])

    def test_formal_pack_net_plaza_uses_the_board_type(self):
        # 網內的牆報廣場（SITES 13.3；LAYOUTS 的 F1）是同一個種類，所以也站得上「看牆報」
        b = next(x for x in self.pack['block'] if x['id'] == 'b_avenue_port')
        self.assertEqual(b['facilities']['F1']['type'], 'notice_board')


if __name__ == '__main__':
    unittest.main()

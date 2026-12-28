"""fix-v017 F1：NPCS 第 15 節（屬性與基本功）→ npc 的 attrs、skills。"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

import npc_stats  # noqa: E402
from lib import md  # noqa: E402
from world_common import load_doc  # noqa: E402

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))


class NpcStats(unittest.TestCase):
    def test_every_npc_has_a_row(self):
        rows, bad = npc_stats.parse()
        self.assertEqual(bad, [])
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            npcs = json.load(f)['content']['npc']
        self.assertEqual({n['id'] for n in npcs}, set(rows))
        for n in npcs:
            self.assertEqual((n['attrs'], n['skills']), (rows[n['id']]['attrs'], rows[n['id']]['skills']), n['id'])

    def test_tables_do_not_look_like_the_name_table(self):
        """ev_names 用表頭「名字、`id`」認 1.5 的對照表；第 15 節的表頭不能長得一樣（流竄 AI 的自稱會蓋掉同名的人）。"""
        doc = load_doc('NPCS')
        hs = md.headings(doc)
        sec = next(h for h in hs if h.text.startswith('15. '))
        for t in md.tables(doc, sec.line, sec.end, hs):
            self.assertNotEqual(t.header[:2], ['名字', '`id`'])


if __name__ == '__main__':
    unittest.main()

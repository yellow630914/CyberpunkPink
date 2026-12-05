"""NPC-GEN-1：NPC_SYSTEM 第 13 節 → 名字池、每區的名單、npc_rule 的文字表（tools/import/npc_gen.py）。

- 轉換不猜：讀不懂的列是 0；標了個數的清單和數到的一樣（labeled 會丟錯）。
- 進版本控制的兩份（engine/data/rules/npc_rules.json 的文字表、ui/src/data/demo/people.gen.json）和現在的設計書轉出來的一樣：改了設計書要重跑 --write。
- 結構：名字池分女名、男名、中性名；每區的職業列帶類、義體列、身分；部位的句子十個部位各三種身材、各 8 句，胸是 5 句〔乳〕＋3 句〔平〕。
"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from tests.helpers import ROOT  # noqa: E402
import npc_gen  # noqa: E402

RULES = os.path.join(ROOT, 'engine', 'data', 'rules', 'npc_rules.json')
DEMO = os.path.join(ROOT, 'ui', 'src', 'data', 'demo', 'people.gen.json')


class NpcGen(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = npc_gen.convert()

    def test_nothing_unresolved(self):
        self.assertEqual(self.m['unresolved'], [])

    def test_pools_split_by_gender(self):
        by = {p['id']: p for p in self.m['pools']}
        for pid in ('np_zh', 'np_ja', 'np_west'):
            self.assertEqual([len(by[pid][k]) for k in ('family', 'given_f', 'given_m', 'given')], [50, 60, 60, 30], pid)
        self.assertEqual(by['np_ja']['factions'], ['hizakura', 'tokko', 'maids', 'guard'])
        self.assertEqual(by['np_west']['order'], 'given_first')
        self.assertTrue(by['np_zh']['call_ah'])
        # 同一個池裡女名、男名、中性名不重複
        for p in self.m['pools']:
            seen = [n for k in ('given_f', 'given_m', 'given') for n in p.get(k, [])]
            self.assertEqual(len(seen), len(set(seen)), p['id'])

    def test_district_weights_sum_to_100(self):
        for d, e in self.m['districts'].items():
            self.assertAlmostEqual(sum(w for _, w in e['names']), 100, places=2, msg=d)

    def test_district_rows(self):
        self.assertEqual(sorted(self.m['districts']), sorted(npc_gen.DISTRICTS.values()))
        rows = {'一般街坊', '社畜', '人偶、舞者', '孤星連', '無宿眾', '牆語者', '無橋'}
        for d, e in self.m['districts'].items():
            self.assertTrue(e['factions'] and e['runner_factions'], d)
            for r in e['occupations']:
                self.assertIn(r['kind'], ('citizen', 'runner'), d)
                self.assertIn(r['cyber'], rows, d)
                self.assertNotIn('（', r['name'], d)
                self.assertTrue(r['status'], d)
        self.assertEqual(self.m['districts']['kabuki42']['gender'], npc_gen.G30)
        self.assertNotIn('gender', self.m['districts']['hive'])

    def test_parts_shape(self):
        parts = self.m['parts']
        self.assertEqual(sorted(parts), sorted(npc_gen.PART_IDS.values()))
        for p, by in parts.items():
            for f in npc_gen.FIGURES:
                self.assertEqual(len(by[f]), 8, f'{p} {f}')
                for s in by[f]:
                    self.assertIn('{他}', s, f'{p} {f}')
        for f in npc_gen.FIGURES:
            marks = [s[:3] for s in parts['chest'][f]]
            self.assertEqual((marks.count('〔乳〕'), marks.count('〔平〕')), (5, 3), f)

    def test_committed_outputs_are_current(self):
        with open(RULES, encoding='utf-8') as f:
            r = json.load(f)[0]
        self.assertEqual(r['names']['nick']['street'], self.m['nick']['street'])
        self.assertEqual(r['names']['nick']['job'], self.m['nick']['job'])
        self.assertEqual(r['looks']['parts'], self.m['parts'])
        self.assertEqual(r['looks']['age']['lines'], self.m['age'])
        self.assertEqual(r['looks']['beard']['lines'], self.m['beard'])
        self.assertEqual(r['looks']['cyber']['used'], self.m['brands']['二手'])
        self.assertEqual(r['looks']['cyber']['brands'], {k: v for k, v in self.m['brands'].items() if k != '二手'})
        with open(DEMO, encoding='utf-8') as f:
            demo = json.load(f)
        self.assertEqual(demo['name_pool'], self.m['pools'])
        self.assertEqual(demo['districts'], self.m['districts'])


if __name__ == '__main__':
    unittest.main()

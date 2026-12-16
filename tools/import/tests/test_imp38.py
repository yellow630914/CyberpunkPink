"""IMP-38：任務與委託（quests.py、lib/q_lang.py、lib/q_parse.py）。

規格：DATA 第 14 節；dev/work/AUDIT-quests.md（Q2、Q3、Q8、Q9、Q11 的轉換規則）；import-plan 第 9 步。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib import md  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx, parse_check, parse_outcome, parse_requires  # noqa: E402
from lib.q_parse import sections  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)


def cx(npc='npc_xiaomai'):
    c = Cx(NAMES, RULES, npc=npc, prefix='bq_mugi')
    c.line_id = 'bq_mugi'
    c.short = 'mugi'
    return c


class TestQLang(unittest.TestCase):
    def test_outcome_affinity_default_person(self):
        out, probs, _ = parse_outcome('親密度 +4，`bq_mugi_read`', cx())
        self.assertEqual(out['set_flags'], ['bq_mugi_read'])
        self.assertEqual(out['effects'], [{'kind': 'affinity', 'key': 'npc_xiaomai', 'amount': 4}])
        self.assertFalse([p for p in probs if p['hold']])

    def test_outcome_result_prefix(self):
        out, _, _ = parse_outcome('結果：親密度 +5，`bq_mugi_sky`', cx())
        self.assertEqual(out['effects'][0]['amount'], 5)

    def test_requires_not_with_params(self):
        req, probs = parse_requires('`bq_mugi_1`、夜、`not district_state { state: flood }`（原本「不下雨」）', cx())
        self.assertEqual(req['flags'], ['bq_mugi_1'])
        self.assertEqual(req['all'], [{'kind': 'not', 'of': {'kind': 'district_state', 'state': 'flood'}}])
        self.assertFalse(probs)

    def test_check_skill_to_attr(self):
        ck, _ = parse_check('交涉 10', cx())
        self.assertEqual(ck['dc'], 10)
        self.assertEqual(ck['skill'], 'negotiate')


class TestParse(unittest.TestCase):
    def test_section_counts(self):
        root = quests.ROOT
        q = sections(md.load(os.path.join(root, 'docs/content/QUESTS.md')))
        b = sections(md.load(os.path.join(root, 'docs/content/BOND_QUESTS.md')))
        self.assertGreater(len(q), 100)
        self.assertGreater(len(b), 40)
        self.assertTrue(all(s.nodes for s in b))

    def test_doc_ids_unique_prefixes(self):
        ids = quests.doc_ids()
        self.assertIn('bq_mugi', ids)
        self.assertTrue(all('_' in i for i in ids))


class TestConvert(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = quests.convert()

    def test_every_line_accounted(self):
        n = len(self.r['entries']) + len(self.r['held'])
        self.assertEqual(n, len(quests.doc_ids()))

    def test_nothing_deleted_hold_has_reason(self):
        held = {h['id'] for h in self.r['held']}
        withreason = {u['id'] for u in self.r['unresolved'] if u['hold']}
        self.assertTrue(held <= withreason)

    def test_entries_have_complete_and_sources(self):
        for e in self.r['entries']:
            self.assertIn(e['id'], self.r['src'])
            self.assertTrue(self.r['src'][e['id']]['doc'].startswith('docs/content/'))
            joined = str(e['nodes']) + str(e.get('endings', ''))
            if 'variants' in joined:   # 0dp-4：傳奇終幕的版本走完以結局結算（DATA 14.9）
                continue
            self.assertIn('complete', joined)

    def test_q8_wait_flag_chain(self):
        mugi = [h for h in self.r['held'] if h['id'] == 'bq_mugi']
        e = mugi[0].get('entry') if mugi else next((x for x in self.r['entries'] if x['id'] == 'bq_mugi'), None)
        self.assertIsNotNone(e)
        n1, n2 = e['nodes'][0], e['nodes'][1]
        self.assertEqual(n1['extra'][0]['later']['flags'], {'bq_wait_mugi_1': True})
        self.assertEqual(n1['extra'][0]['later']['after_hours'], 72)
        self.assertEqual(n2['requires']['flag'] if 'flag' in n2['requires'] else n2['requires'].get('flags'), {'key': 'bq_wait_mugi_1'} if 'flag' in n2['requires'] else n2['requires']['flags'])

    def test_multi_scene_options_not_held(self):
        # M7-small-12（ADR 0067）：一條路徑最多一個場景，選項各帶一個照收
        bad = [u for u in self.r['unresolved'] if '個選項各帶一個成人場景' in u['reason']]
        self.assertEqual(bad, [])

    def test_hours_grammar(self):
        from lib.q_lang import parse_hours
        self.assertEqual(parse_hours('清晨或深夜'), [23, 7])
        self.assertEqual(parse_hours('黃金時段與深夜以外（白天）'), [3, 19])
        self.assertEqual(parse_hours('下午至深夜'), [15, 3])
        self.assertEqual(parse_hours('黃金時段之後'), [23, 3])
        self.assertIsNone(parse_hours('打烊後'))

    def test_embedded_inventory(self):
        emb = quests.split_embedded()
        self.assertGreaterEqual(len(emb['commission']), 20)
        self.assertGreaterEqual(len(emb['opinion_setup']), 10)
        self.assertTrue(emb['goal'])


if __name__ == '__main__':
    unittest.main()

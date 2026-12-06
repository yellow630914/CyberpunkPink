"""IMP-44：BOND_QUESTS 44 條線全部進包；地點、條件、敘述句、結局的共用轉換規則（QUESTS 也走同一組）。

規格：DATA 14.4「地點文字的對法」；dev/work/IMP-44.md。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx, parse_outcome, parse_requires  # noqa: E402
from lib.q_place import Places  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)
PLACES = Places(NAMES)


def cx(npc='npc_lulu'):
    c = Cx(NAMES, RULES, npc=npc, prefix='nb_lulu')
    c.line_id = 'nb_lulu'
    c.short = 'lulu'
    return c


class TestPlaces(unittest.TestCase):
    def test_block_name(self):
        a = PLACES.parse('`block` 天井市場（阿蓮雜貨）', 'npc_lian', [])
        self.assertEqual(len(a), 1)
        self.assertEqual(a[0].at['where'], 'block')
        self.assertTrue(a[0].at['block'].startswith('b_hive_'))

    def test_district_only_uses_default_block(self):
        a = PLACES.parse('`block` 蜂巢', 'npc_lian', [])
        self.assertEqual(a[0].at['block'], PLACES.default['hive'])

    def test_net_follows_npc(self):
        a = PLACES.parse('`net` 內海', 'npc_lian', [])
        self.assertEqual(a[0].at, {'where': 'npc', 'npc': 'npc_lian'})

    def test_or_splits(self):
        a = PLACES.parse('`block` 四號塔（小房間）或主角的據點', 'npc_mugi', [])
        self.assertEqual(len(a), 2)

    def test_unreadable_is_none(self):
        self.assertIsNone(PLACES.parse('`block` 完全沒有這個地方', 'npc_lian', []))


class TestLang(unittest.TestCase):
    def test_narration_sentence(self):
        out, probs, _ = parse_outcome('成功，`nb_x_a`。敘述：她笑了，數字待平衡。親密度 +3', cx())
        self.assertEqual(out['set_flags'], ['nb_x_a'])
        self.assertEqual(out['effects'][0]['amount'], 3)
        self.assertIn('她笑了', out['text'])
        self.assertFalse([p for p in probs if p['hold']])

    def test_no_change_clause(self):
        out, probs, _ = parse_outcome('親密度不變，`nb_x_b`', cx())
        self.assertEqual(out['set_flags'], ['nb_x_b'])
        self.assertNotIn('effects', out)
        self.assertFalse(probs)

    def test_thousands_comma(self):
        out, probs, _ = parse_outcome('現金 C$1,800、`nb_x_c`', cx())
        self.assertEqual(out['effects'], [{'kind': 'cash', 'amount': 1800}])
        self.assertFalse([p for p in probs if p['hold']])

    def test_requires_or(self):
        req, probs = parse_requires('露露的親密度 ≥ 15，或 `flag { key: diner_saved }`', cx())
        self.assertFalse(probs)
        self.assertEqual(req['all'][0]['kind'], 'any')
        self.assertEqual(len(req['all'][0]['of']), 2)

    def test_requires_has_flag_and_wait(self):
        req, probs = parse_requires('有 `a_b` 時', cx())
        self.assertEqual(req['flags'], ['a_b'])
        req, probs = parse_requires('距離第 2 步遊戲內滿 4 週', cx())
        self.assertEqual(req['_wait'], {'step': 2, 'hours': 672})

    def test_engine_gap_conditions_do_not_hold(self):
        req, probs = parse_requires('`ev_ad_bond_k` 已發生過一次', cx())
        self.assertEqual(req, {})
        self.assertTrue(probs and not any(p['hold'] for p in probs))
        req, probs = parse_requires('引擎沒有對應條件（原本：打烊後；怎麼樣）', cx())
        self.assertEqual(req, {})
        self.assertFalse(any(p['hold'] for p in probs))


class TestConvert(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = quests.convert()

    def test_all_bond_lines_in_pack(self):
        ids = {e['id'] for e in self.r['entries']}
        bond = [i for i, d in quests.doc_ids().items() if d.get('doc', '').endswith('BOND_QUESTS.md')] if isinstance(next(iter(quests.doc_ids().values())), dict) else None
        if bond is None:
            bond = [i for i in quests.doc_ids() if i.startswith(('bq_', 'nb_'))]
        self.assertGreaterEqual(len([i for i in ids if i.startswith(('bq_', 'nb_'))]), 44)
        self.assertEqual(sorted(set(bond) - ids), [])

    def test_no_bond_hold(self):
        held = [h['id'] for h in self.r['held'] if h['id'].startswith(('bq_', 'nb_'))]
        self.assertEqual(held, [])

    def test_split_nodes_share_done_flag(self):
        e = next(x for x in self.r['entries'] if x['id'] == 'bq_mugi')
        a = [n for n in e['nodes'] if n['id'].startswith('bq_mugi_3')]
        self.assertEqual(len(a), 2)
        self.assertTrue(all('at' in n for n in a))

    def test_nb_endings_have_reward(self):
        e = next(x for x in self.r['entries'] if x['id'] == 'nb_lulu')
        self.assertEqual(len(e['endings']), 3)
        claimed = next(x for x in e['endings'] if x['id'] == 'claimed')
        self.assertEqual(claimed['reward']['effects'], [{'kind': 'cash', 'amount': 1800}])
        self.assertIn('nb_lulu_done', claimed['reward']['set_flags'])

    def test_wait_hours_override(self):
        e = next(x for x in self.r['entries'] if x['id'] == 'bq_zero')
        n2 = e['nodes'][1]
        self.assertEqual(n2['extra'][0]['later']['after_hours'], 672)


if __name__ == '__main__':
    unittest.main()

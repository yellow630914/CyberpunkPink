"""DATA-1：首領的不受嘲諷特徵、七個調校、說悄悄話（outside）、物品 tags。照規格轉寫的檢查，不驗平衡。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import enemies  # noqa: E402
import tuning  # noqa: E402
from lib import schema  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(IMPORT))


class BossTrait(unittest.TestCase):
    def test_only_bosses_get_trait_and_trait_is_valid(self):
        es = [{'id': 'a', 'rank': 'boss'}, {'id': 'b', 'rank': 'elite'}]
        self.assertEqual(enemies.add_boss_trait(es), 1)
        self.assertEqual(es[0]['traits'], ['et_boss_no_taunt'])
        self.assertNotIn('traits', es[1])
        self.assertEqual(enemies.add_boss_trait(es), 0)  # 不重複
        self.assertEqual(schema.check_entry(schema.load_schema('enemy_trait'), enemies.BOSS_TRAIT), [])
        self.assertEqual(enemies.BOSS_TRAIT['tags'], ['immune:taunt'])


class Tuning(unittest.TestCase):
    def test_seven_entries_with_ids_and_sources(self):
        r = tuning.convert()
        self.assertEqual(len(r['entries']), 8)   # 七列＋IMP-29 的靜水原型版
        proto = next(e for e in r['entries'] if e['id'] == 'tn_still_water_proto')
        self.assertEqual([x['amount'] for x in proto['effects']], [4, 4])
        self.assertEqual(proto['flags'], ['no_full_sync'])
        for e in r['entries']:
            self.assertTrue(e['id'].startswith('tn_'), e['id'])
            self.assertIn('正：', e['desc'])
            self.assertIn(e['id'], r['src'])
            self.assertIn('LEWD_SYSTEM' if e['id'] != 'tn_still_water_proto' else 'QUESTS', r['src'][e['id']]['doc'])
        self.assertFalse([u for u in r['unresolved'] if u['hold']])


class Rules(unittest.TestCase):
    def test_statuses_present(self):
        rows = json.load(open(os.path.join(ROOT, 'engine', 'data', 'rules', 'battle_statuses.json'), encoding='utf-8'))
        by = {r['id']: r for r in rows}
        self.assertTrue(by['bodyguard']['guard'])
        self.assertTrue(by['taunting']['taunt'])
        self.assertTrue(by['cloaked']['stealth'])
        self.assertIn('attack', by['cloaked']['breaks_on'])


if __name__ == '__main__':
    unittest.main()

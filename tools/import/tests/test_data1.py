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
        self.assertEqual(len(r['entries']), 12)   # 七列＋靜水原型版（IMP-29）＋四份原型版（IMP-35）
        proto = next(e for e in r['entries'] if e['id'] == 'tn_still_water_proto')
        self.assertEqual([x['amount'] for x in proto['effects']], [4, 4])
        self.assertEqual(proto['flags'], ['no_full_sync'])
        for e in r['entries']:
            self.assertTrue(e['id'].startswith('tn_'), e['id'])
            self.assertIn('正：', e['desc'])
            self.assertIn(e['id'], r['src'])
            self.assertIn('QUESTS' if e['id'].endswith('_proto') else 'LEWD_SYSTEM', r['src'][e['id']]['doc'])
        self.assertFalse([u for u in r['unresolved'] if u['hold']])

    def test_imp35_four_protos(self):
        r = tuning.convert()
        by = {e['id']: e for e in r['entries']}
        protos = ['tn_still_water_proto', 'tn_craving_proto', 'tn_ice_queen_proto', 'tn_loyal_dog_proto', 'tn_spotlight_proto']
        for tid in protos:
            self.assertIn({'stat': 'sink_floor', 'amount': 2}, by[tid]['cons'], tid)
            self.assertTrue(by[tid]['name'] and by[tid]['desc'], tid)
        self.assertEqual(by['tn_craving_proto']['name'], '渴求・Endless')
        self.assertIn({'stat': 'sink_weekly_gain', 'amount': 2}, by['tn_craving_proto']['cons'])
        self.assertEqual(by['tn_craving_proto']['effects'][0]['per']['every'], 8)
        self.assertNotIn('sink_weekly', by['tn_craving_proto']['flags'])
        self.assertNotIn('tuning_fuse', json.dumps(by['tn_craving_proto']))   # 拔不掉在〈門前〉結局，不在調校本身
        self.assertIn({'stat': 'docility_vs.$target', 'amount': 40}, by['tn_loyal_dog_proto']['cons'])
        self.assertIn({'stat': 'sink_weekly_gain', 'amount': 1}, by['tn_loyal_dog_proto']['cons'])
        self.assertEqual(by['tn_loyal_dog_proto']['target'], 'person')
        self.assertEqual(by['tn_ice_queen_proto']['effects'][0]['amount'], 5)
        self.assertEqual(sorted(by['tn_ice_queen_proto']['flags']), ['afterglow_none', 'no_intimacy_anchor', 'sink_resist'])
        self.assertEqual(by['tn_spotlight_proto']['effects'][0]['amount'], 3)
        self.assertEqual([x['check']['tags'][0] for x in by['tn_spotlight_proto']['effects']], ['watched', 'audience:1', 'audience:2'])   # 亮點的近似，最多 +5
        self.assertTrue([u for u in r['unresolved'] if u['id'] == 'tn_spotlight_proto' and u['class'] == 'approx'])
        self.assertEqual(by['tn_spotlight_proto']['cons'][0]['amount'], -3)
        self.assertIn('fame_double', by['tn_spotlight_proto']['flags'])
        for tid in protos[1:]:   # 附帶效果留在結局，調校本身不帶 wa_justice_net、燈熄 +1
            self.assertNotIn('wa_justice_net', json.dumps(by[tid], ensure_ascii=False))
        gaps = [u for u in r['unresolved'] if u['class'] == 'engine-gap' and u['id'].endswith('_proto')]
        self.assertTrue(all(u['hold'] is False for u in gaps))
        self.assertFalse([u for u in gaps if '沉溺的下限' in u['reason']])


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

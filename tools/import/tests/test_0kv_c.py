"""工單 0kv-C（戰敗事件「共通的結果」帳單以外的效果補匯入；df_triage_platinum 問她那一項失敗收 1600）：
出處 docs/content/DEFEAT_EVENTS.md 各件的「共通的結果」。選項那一行寫了「共通的結果」才套；自己已寫同種效果的不另加。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import defeat  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402


def all_effects(o):
    return [x for lst in o['outcomes'].values() if isinstance(lst, list) for x in lst]


def kinds(o, kind):
    return [x for x in all_effects(o) if x['kind'] == kind]


class CommonEffects(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = defeat.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def opts(self, eid, stage):
        return {o['id']: o for o in self.by[eid]['versions']['default']['stages'][stage]['options']}

    def test_platinum(self):
        o = self.opts('df_triage_platinum', 0)
        self.assertIn({'kind': 'flag', 'key': 'record_leak:angel', 'value': True}, o['pay']['outcomes']['any'])
        for oid in ('split', 'ask', 'complain'):
            self.assertEqual(kinds(o[oid], 'flag'), [])
        bill = {'kind': 'bill', 'amount': 1600, 'name': '手術費', 'weeks': 1, 'pay': 'either'}
        self.assertEqual(o['ask']['outcomes']['fail'], [bill])
        self.assertEqual([b['amount'] for b in o['ask']['outcomes']['success']], [1120])
        self.assertEqual([b['amount'] for b in kinds(o['ask'], 'bill')], [1120, 1600])

    def test_quarantine_center(self):
        o = self.opts('df_quarantine_center', 1)['pay']['outcomes']['any']
        self.assertIn({'kind': 'condition', 'id': 'cd_suppressant', 'days': 7}, o)
        self.assertIn({'kind': 'sink', 'amount': -3}, o)
        self.assertIn({'kind': 'flag', 'key': 'hostility_floor:suppress:+10', 'value': True}, o)
        for oid, x in self.opts('df_quarantine_center', 1).items():
            if oid != 'pay':
                self.assertEqual(kinds(x, 'sink'), [])
        # 第一段自己寫了抑制劑療程 3 天的 deny 不動
        d = self.opts('df_quarantine_center', 0)['deny']
        self.assertEqual([c['days'] for c in kinds(d, 'condition')], [3])

    def test_netvigil(self):
        lock = {'kind': 'condition', 'id': 'cd_bridge_locked', 'days': 7}
        floor = {'kind': 'flag', 'key': 'hostility_floor:netvigil:+10', 'value': True}
        w = self.opts('df_bridge_lock_censor', 1)['watch']['outcomes']['any']
        self.assertEqual([lock, floor], w)
        # 「鎖橋照判：第二段的共通的結果」只是指到後面，第一段的選項不自己套
        for oid in ('plead', 'argue', 'endure', 'rush'):
            self.assertNotIn(floor, all_effects(self.opts('df_bridge_lock_censor', 0)[oid]))
        scan = self.opts('df_bridge_lock_raid', 0)['scan']['outcomes']['any']
        self.assertEqual([x['key'] for x in scan if x['kind'] == 'flag'], ['record_leak:netvigil', 'hostility_floor:netvigil:+10'])
        self.assertIn(lock, scan)
        q = self.opts('df_bridge_lock_raid', 1)['quiet']['outcomes']
        self.assertIn(lock, q['success'])
        for oid in ('trick', 'info'):
            self.assertEqual([c['days'] for c in kinds(self.opts('df_bridge_lock_raid', 0)[oid], 'condition')], [3])

    def test_blacklace_clinic(self):
        c = self.opts('df_polluted_blacklace', 0)['clinic']
        self.assertEqual(kinds(c, 'sink'), [{'kind': 'sink', 'amount': 5}] * 2)
        for oid in ('look', 'ignore', 'redive'):
            self.assertEqual(kinds(self.opts('df_polluted_blacklace', 0)[oid], 'sink'), [])

    def test_unplaced_events_unchanged(self):
        for eid in ('df_lab_sanatorium', 'df_lab_field', 'df_quarantine_field', 'df_polluted_imprint', 'df_polluted_deep'):
            for st in self.by[eid]['versions']['default']['stages']:
                for o in st['options']:
                    self.assertNotIn('record_leak:nectar', [x.get('key') for x in all_effects(o)])
        un = [u for u in self.r['unresolved'] if u['id'] in ('df_lab_field', 'df_quarantine_field') and '共通的效果' in u['reason']]
        self.assertEqual(len(un), 2)
        self.assertTrue(all(not u['hold'] for u in un))

    def test_no_hold(self):
        for u in self.r['unresolved']:
            if u.get('hold'):
                self.assertNotIn('共通的', u['reason'])

    def test_parse(self):
        n = Names()
        ru = build_rules(n)
        ctx = {'pronoun_cast': '$a'}
        effs, sk = defeat._common_effects('`bill +1300`（療程費）、`condition 抑制劑療程`（7 天：x）、`sink −3`、`flag hostility_floor:suppress:+10`', n, ru, ctx)
        self.assertEqual([x['kind'] for x in effs], ['condition', 'sink', 'flag'])
        self.assertEqual(effs[0], {'kind': 'condition', 'id': 'cd_suppressant', 'days': 7})
        self.assertEqual(sk, [])
        effs, sk = defeat._common_effects('`sink +5`（3～6；x）、`condition habit:<群落的標籤>`（7 天）、`memory`（x）', n, ru, ctx)
        self.assertEqual(effs, [{'kind': 'sink', 'amount': 5}])
        self.assertEqual(sk, ['condition habit:<群落的標籤>', 'memory'])

    def test_option_ref(self):
        # 同一個勢力的下限不論 +5 或 +10 算同種
        self.assertEqual(defeat._effect_sig({'kind': 'flag', 'key': 'hostility_floor:a:+5'}), defeat._effect_sig({'kind': 'flag', 'key': 'hostility_floor:a:+10'}))


if __name__ == '__main__':
    unittest.main()

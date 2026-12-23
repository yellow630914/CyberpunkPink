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
        self.assertIn({'kind': 'sink', 'amount': -3}, o)
        self.assertIn({'kind': 'hostility_floor', 'key': 'suppress', 'amount': 10, 'days': 7}, o)   # 0kv-D：旗標換成真效果
        # 0ma（C4-063）：療程改在第一段上，出所付錢不再重上 7 天（會蓋掉 deny 的 3 天）
        self.assertEqual([x for x in o if x['kind'] == 'condition'], [])
        for oid, x in self.opts('df_quarantine_center', 1).items():
            if oid != 'pay':
                self.assertEqual(kinds(x, 'sink'), [])
        first = self.opts('df_quarantine_center', 0)
        for oid in ('drain', 'hold', 'ask'):
            self.assertEqual({c['days'] for c in kinds(first[oid], 'condition')}, {7}, oid)
        for level, days in (('success', 3), ('fail', 7)):
            self.assertEqual([c['days'] for c in first['deny']['outcomes'][level] if c['kind'] == 'condition'], [days], level)

    def test_netvigil(self):
        floor = {'kind': 'hostility_floor', 'key': 'netvigil', 'amount': 10, 'days': 7}   # 0kv-D：旗標換成真效果
        lock = {'kind': 'condition', 'id': 'cd_bridge_locked', 'days': 7}
        # 0ma（C4-056）：鎖橋改在第一段每一個選項上；第二段不重上（重上會蓋掉天數）
        self.assertEqual(self.opts('df_bridge_lock_censor', 1)['watch']['outcomes']['any'], [])
        first = self.opts('df_bridge_lock_censor', 0)
        for oid, o in first.items():
            for level, lst in o['outcomes'].items():
                self.assertEqual(len([x for x in lst if x.get('id') == 'cd_bridge_locked']), 1, f'{oid}.{level}')
        self.assertEqual([x['days'] for x in first['plead']['outcomes']['any'] if x['kind'] == 'condition'], [5])
        self.assertIn(floor, first['rush']['outcomes']['any'])
        raid = self.opts('df_bridge_lock_raid', 0)
        scan = raid['scan']['outcomes']['any']
        self.assertEqual([x['key'] for x in scan if x['kind'] == 'flag'], ['record_leak:netvigil'])
        self.assertIn(floor, scan)
        self.assertIn(lock, scan)
        for oid in ('trick', 'info'):
            self.assertEqual([x['days'] for x in raid[oid]['outcomes']['success'] if x['kind'] == 'condition'], [3], oid)
            self.assertEqual([x['days'] for x in raid[oid]['outcomes']['fail'] if x['kind'] == 'condition'], [7], oid)
        # 掙開手銬跳車成功：鎖橋拿掉
        brk = self.opts('df_bridge_lock_raid', 1)['break']['outcomes']['success']
        self.assertIn({'kind': 'condition', 'id': 'cd_bridge_locked', 'end': True}, brk)

    def test_blacklace_clinic(self):
        c = self.opts('df_polluted_blacklace', 0)['clinic']
        self.assertEqual(kinds(c, 'sink'), [{'kind': 'sink', 'amount': 5}] * 2)
        # 0ma（C4-064）：第一段每一個選項都漲沉溺、留習慣；第二段不再加
        for oid in ('look', 'ignore', 'redive'):
            for level, lst in self.opts('df_polluted_blacklace', 0)[oid]['outcomes'].items():
                self.assertIn({'kind': 'sink', 'amount': 5}, lst, f'{oid}.{level}')
                self.assertIn({'kind': 'condition', 'id': 'habit:tg_bind', 'days': 7}, lst, f'{oid}.{level}')
        for o in self.opts('df_polluted_blacklace', 1).values():
            self.assertEqual(kinds(o, 'sink'), [])

    def test_unplaced_events_now_placed_by_0kv_d(self):
        # 0kv-D 起這五件整件都套（取消的選項除外），見 test_0kv_d.py；這裡只留「還是沒有 field-mismatch 擋住」
        un = [u for u in self.r['unresolved'] if u['id'] in ('df_lab_field', 'df_quarantine_field') and '共通的效果' in u['reason']]
        self.assertEqual(un, [])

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

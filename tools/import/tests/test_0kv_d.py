"""工單 0kv-D（戰敗事件「共通的結果」續補：整件都套的五件、hostility_floor 真效果、blacklace clinic 的 cred −1300）。
出處 docs/content/DEFEAT_EVENTS.md：lab_sanatorium／lab_field／quarantine_field／polluted_imprint／polluted_deep 的「共通的結果」與各選項的取消說明。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import defeat  # noqa: E402


def all_effects(o):
    return [x for lst in o['outcomes'].values() if isinstance(lst, list) for x in lst]


LEAK = {'kind': 'flag', 'key': 'record_leak:nectar', 'value': True}
TREAT3 = {'kind': 'condition', 'id': 'cd_suppressant', 'days': 3}
FLOOR3 = {'kind': 'hostility_floor', 'key': 'suppress', 'amount': 10, 'days': 3}


class D(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = defeat.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def opts(self, eid):
        return {o['id']: o for st in self.by[eid]['versions']['default']['stages'] for o in st['options']}

    def test_lab(self):
        for eid, cancel in (('df_lab_sanatorium', 'steal'), ('df_lab_field', 'run')):
            for oid, o in self.opts(eid).items():
                if oid == cancel:
                    self.assertNotIn(LEAK, all_effects(o))
                else:
                    for k, lst in o['outcomes'].items():
                        self.assertIn(LEAK, lst, f'{eid}.{oid}.{k}')

    def test_quarantine_field(self):
        for oid, o in self.opts('df_quarantine_field').items():
            if oid == 'slip':
                self.assertNotIn(TREAT3, all_effects(o))
                continue
            for k, lst in o['outcomes'].items():
                self.assertIn(TREAT3, lst, f'{oid}.{k}')
                self.assertIn(FLOOR3, lst, f'{oid}.{k}')

    def test_sink(self):
        # 0ma（使用者 2026-12-23，C4-065）：污染只加一次，只套第一段
        for eid in ('df_polluted_imprint', 'df_polluted_deep'):
            for o in self.by[eid]['versions']['default']['stages'][1]['options']:
                self.assertNotIn({'kind': 'sink', 'amount': 5}, all_effects(o), f"{eid}.{o['id']}")
            for o in self.by[eid]['versions']['default']['stages'][0]['options']:
                oid = o['id']
                if any(x['kind'] == 'sink' and x['amount'] != 5 for x in all_effects(o)):
                    continue   # 自己寫了沉溺的選項不另加
                for k, lst in o['outcomes'].items():
                    self.assertIn({'kind': 'sink', 'amount': 5}, lst, f'{eid}.{oid}.{k}')

    def test_no_floor_flags_left(self):
        for e in self.r['entries']:
            self.assertNotIn('hostility_floor:', str(e).replace("'kind': 'hostility_floor'", ''), e['id'])

    def test_floor_days_match_state(self):
        c = self.opts('df_bridge_lock_censor')
        self.assertEqual(c['rush']['outcomes']['any'][-1], {'kind': 'hostility_floor', 'key': 'netvigil', 'amount': 10, 'days': 7})
        self.assertEqual(c['argue']['outcomes']['critical'][-1], {'kind': 'hostility_floor', 'key': 'netvigil', 'amount': 5, 'days': 3})
        self.assertIn({'kind': 'hostility_floor', 'key': 'suppress', 'amount': 10, 'days': 7}, self.opts('df_quarantine_center')['pay']['outcomes']['any'])

    def test_clinic_cred(self):
        c = self.opts('df_polluted_blacklace')['clinic']
        self.assertEqual(c['outcomes']['success'], [{'kind': 'cred', 'amount': -1300}, {'kind': 'sink', 'amount': 5}])
        # 0ma（C4-064）：清掉一半的那一格習慣縮成三天
        self.assertEqual(c['outcomes']['fail'], [{'kind': 'cred', 'amount': -1300}, {'kind': 'condition', 'id': 'habit:tg_bind', 'days': 3}, {'kind': 'sink', 'amount': 5}])

    def test_no_mismatch(self):
        self.assertEqual([u for u in self.r['unresolved'] if '共通的效果' in u['reason']], [])


if __name__ == '__main__':
    unittest.main()

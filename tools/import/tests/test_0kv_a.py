"""工單 0kv-A（戰敗事件「共通的結果」的帳單補匯入）：
- df_triage_platinum 的 `bill +1600`（手術費）、df_quarantine_center 的 `bill +1300`（療程費）寫進選項那一行寫了「共通的結果」的選項；
- 選項自己寫了帳單的不另加；沒寫「共通的結果」的選項不加；0kq-AN 的天使急救不受影響。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import defeat  # noqa: E402


def bills(o):
    return [x for lst in o['outcomes'].values() if isinstance(lst, list) for x in lst if x['kind'] == 'bill']


class CommonBills(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = defeat.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def opts(self, eid, stage):
        return {o['id']: o for o in self.by[eid]['versions']['default']['stages'][stage]['options']}

    def test_platinum_pay(self):
        o = self.opts('df_triage_platinum', 0)
        self.assertEqual(bills(o['pay']), [{'kind': 'bill', 'amount': 1600, 'name': '手術費', 'weeks': 1, 'pay': 'either'}])
        self.assertEqual([b['amount'] for b in bills(o['split'])], [600])
        self.assertEqual([b['amount'] for b in bills(o['ask'])], [1120, 1600])  # 0kv-C：問她那一項失敗也收 1600
        self.assertEqual([b['amount'] for b in bills(o['complain'])], [800, 1600, 200])  # 0ma（C4-058）：投訴不成手術費照收

    def test_platinum_stage2_untouched(self):
        o = self.opts('df_triage_platinum', 1)
        self.assertEqual(bills(o['refuse']), [])  # 0ma（C4-058）：帳單第一段就開好了，第二段不再開
        self.assertEqual(bills(o['test']), [])
        self.assertEqual(bills(o['skip']), [])

    def test_quarantine_pay(self):
        o = self.opts('df_quarantine_center', 1)
        self.assertEqual(bills(o['pay']), [{'kind': 'bill', 'amount': 1300, 'name': '療程費', 'weeks': 1, 'pay': 'either'}])
        self.assertEqual([b['amount'] for b in bills(o['informant'])], [650])
        self.assertEqual(bills(o['escape']), [])
        for x in self.opts('df_quarantine_center', 0).values():
            self.assertEqual(bills(x), [])

    def test_angel_unchanged(self):
        o = self.opts('df_triage_members', 0)
        for x in o.values():
            for lst in x['outcomes'].values():
                self.assertEqual([b['amount'] for b in lst if b['kind'] == 'bill'], [500])
        self.assertEqual([e['id'] for e in self.r['entries'] if e.get('angel')], ['df_triage_members'])

    def test_label_with_note(self):
        import re
        m = defeat._COMMON_LINE.match('- **共通的結果**（選項自己寫了 bill 的，以選項的為準；暫定）：`bill +1600`（手術費），`flag x`')
        self.assertIn('bill +1600', m.group(1))
        self.assertEqual(defeat._common_bill('`bill +1300`（療程費）、`sink −3`', True)['name'], '療程費')
        self.assertEqual(defeat._common_bill('`bill +500`（近似：x）', False)['name'], '急救費')
        self.assertIsNone(defeat._common_bill('`sink +5`', True))

    def test_no_new_hold(self):
        for eid in ('df_triage_platinum', 'df_quarantine_center'):
            self.assertEqual([u for u in self.r['unresolved'] if u['id'] == eid and u.get('hold')], [])
            self.assertEqual([u for u in self.r['unresolved'] if u['id'] == eid and '共通的帳單' in u.get('reason', '')], [])


if __name__ == '__main__':
    unittest.main()

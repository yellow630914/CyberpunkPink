"""工單 0kq-AN（補天使急救）：
- 戰敗事件轉換器讀 `**angel**：true`，標 `angel: true`，並把「共通的結果」的 `bill +N` 寫進 default 第一段的每個選項；
- 區的常駐修正 mods：舊港 angel_bill 2、鏽帶 1.5、地下層 0（DISTRICTS 的資料括號）。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import defeat  # noqa: E402
import mods  # noqa: E402

BILL = {'kind': 'bill', 'amount': 500, 'name': '急救費', 'weeks': 1, 'pay': 'either'}


class AngelDefeatEvent(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = defeat.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def test_only_members_event_is_angel(self):
        self.assertEqual([e['id'] for e in self.r['entries'] if e.get('angel')], ['df_triage_members'])

    def test_common_bill_in_every_first_stage_option(self):
        stage0 = self.by['df_triage_members']['versions']['default']['stages'][0]
        self.assertEqual([o['id'] for o in stage0['options']], ['relax', 'sit', 'ask'])
        for o in stage0['options']:
            for lst in o['outcomes'].values():
                self.assertEqual([x for x in lst if x['kind'] == 'bill'], [BILL])

    def test_second_stage_has_no_bill(self):
        stage1 = self.by['df_triage_members']['versions']['default']['stages'][1]
        self.assertNotIn("'bill'", repr(stage1))

    def test_no_new_problem_for_the_event(self):
        un = [u for u in self.r['unresolved'] if u.get('id') == 'df_triage_members' and u.get('hold')]
        self.assertEqual(un, [])

    def test_option_with_own_bill_wins(self):
        version = {'stages': [{'options': [
            {'id': 'a', 'outcomes': {'any': [{'kind': 'bill', 'amount': 100, 'name': 'x', 'weeks': 1, 'pay': 'either'}]}},
            {'id': 'b', 'outcomes': {'success': [], 'fail': []}},
        ]}]}
        self.assertTrue(defeat._put_common_bill(version, BILL))
        a, b = version['stages'][0]['options']
        self.assertEqual([x['amount'] for x in a['outcomes']['any']], [100])
        self.assertEqual(b['outcomes'], {'success': [BILL], 'fail': [BILL]})


class DistrictAngelBill(unittest.TestCase):
    def test_districts(self):
        r = mods.convert()
        by = {d['id']: d['mods'] for d in r['districts']}
        self.assertEqual(by['oldport']['angel_bill'], 2)
        self.assertEqual(by['rustbelt']['angel_bill'], 1.5)
        self.assertEqual(by['under']['angel_bill'], 0)
        self.assertEqual(sorted(k for k, m in by.items() if 'angel_bill' in m), ['oldport', 'rustbelt', 'under'])
        self.assertEqual([u for u in r['unresolved'] if u.get('hold')], [])


if __name__ == '__main__':
    unittest.main()

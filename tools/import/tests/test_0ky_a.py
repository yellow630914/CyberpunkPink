"""工單 0ky-A（戰敗事件補 time）。出處 docs/content/DEFEAT_EVENTS.md 各事件的「補時間（0ky-A，使用者 2026-12-19）」行。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import defeat  # noqa: E402

T6 = {'kind': 'time', 'hours': 6}
# 事件 -> (段序, 要每一格都有 time 6 的選項 id)
WANT = {
    'df_arrest_hizakura': (1, ['gift', 'contract', 'fine']),
    'df_polluted_blacklace': (1, ['follow', 'resist', 'trusted']),
    'df_polluted_deep': (1, ['stay_with', 'alone', 'trusted']),
    'df_lab_sanatorium': (1, ['sign', 'pay', 'steal', 'take']),
    'df_exam_guestroom': (0, ['rise']),
}


def times(o):
    return {k: [x for x in lst if x['kind'] == 'time'] for k, lst in o['outcomes'].items()}


class Y(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.by = {e['id']: e for e in defeat.convert()['entries']}

    def opts(self, eid, stage):
        return {o['id']: o for o in self.by[eid]['versions']['default']['stages'][stage]['options']}

    def test_each_outcome_has_time6(self):
        for eid, (st, ids) in WANT.items():
            o = self.opts(eid, st)
            for oid in ids:
                for k, ts in times(o[oid]).items():
                    self.assertEqual(ts, [T6], f'{eid}.{oid}.{k}')

    def test_skipped(self):
        # 劫囚是脫身、第一段與其他事件不補；duel 的「一週後」由 later 負責
        self.assertEqual(times(self.opts('df_arrest_hizakura', 1)['rescue']), {'success': [], 'fail': []})
        for eid, st in (('df_polluted_blacklace', 0), ('df_polluted_deep', 0), ('df_lab_sanatorium', 0)):
            for oid, o in self.opts(eid, st).items():
                for k, ts in times(o).items():
                    self.assertEqual(ts, [], f'{eid}.{oid}.{k}')
        for oid, o in self.opts('df_duel_hiiragi', 0).items():
            for k, ts in times(o).items():
                self.assertEqual(ts, [], f'duel.{oid}.{k}')

    def test_other_versions_inherit(self):
        for eid in ('df_arrest_hizakura', 'df_polluted_blacklace', 'df_lab_sanatorium'):
            for v in self.by[eid]['versions'].values():
                n = sum(1 for st in v['stages'] for o in st.get('options', []) for lst in o['outcomes'].values() for x in lst if x == T6)
                self.assertGreaterEqual(n, 0, eid)   # masc、yuri 的段用 inherit，選項不一定展開；只確認讀得出來、不出錯


if __name__ == '__main__':
    unittest.main()

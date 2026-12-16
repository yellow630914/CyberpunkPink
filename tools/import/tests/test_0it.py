"""0it：事件的 guarantee_once（條件第一次成立時保底送一次）。

規格：EVENTS 2.1（欄位表）、DATA 第 5 節、LURE_EVENTS「牆薄一點」的類型一行。
跑法：python3 -I -m unittest discover -s tools/import/tests -t tools/import（或單跑這個檔）。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import events  # noqa: E402
from lib.ev_where import parse_type  # noqa: E402

_EVENTS = None


def events_dict():
    import json
    with open(os.path.join(IMPORT, 'dict', 'events.json'), encoding='utf-8') as f:
        return json.load(f)['_meta']


class GuaranteeOnly(unittest.TestCase):
    """類型一行的 `guarantee_once: true` 轉成事件的 guarantee_once。"""

    def test_parse_type(self):
        d = events_dict()
        tp = parse_type('機會；權重 3；重複間隔 14 天；`guarantee_once: true`（條件第一次成立時送一次；之後照機率）。', d)
        self.assertIs(tp.get('guarantee_once'), True)
        self.assertEqual((tp.get('category'), tp.get('weight'), tp.get('repeat_days')), ('opportunity', 3, 14))
        self.assertEqual(tp['problems'], [])

    def test_parse_type_bare_and_false(self):
        d = events_dict()
        self.assertIs(parse_type('機會；權重 1；`guarantee_once`', d).get('guarantee_once'), True)
        self.assertIs(parse_type('機會；權重 1；`guarantee_once: false`', d).get('guarantee_once'), False)
        self.assertNotIn('guarantee_once', parse_type('機會；權重 1', d))

    def test_queen_thin(self):
        global _EVENTS
        if _EVENTS is None:
            _EVENTS = events.convert()
        got = {e['id']: e for e in _EVENTS['entries']}
        e = got['wa_mm_queen_thin']
        self.assertIs(e.get('guarantee_once'), True)
        self.assertEqual(e['repeat_days'], 14)
        self.assertEqual(e['triggers'], ['daily'])
        # 寫保底的：夜后的牆（0it）與新年參拜（0ju）
        self.assertEqual(sorted(x for x, v in got.items() if v.get('guarantee_once')), sorted(['wa_mm_queen_thin', 'ev_st_sakura_new_year_prayer']))


if __name__ == '__main__':
    unittest.main()

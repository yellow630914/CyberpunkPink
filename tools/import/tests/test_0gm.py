"""0gm：事件「有人替你蓋了外套」（ev_st_sleep_coat）只在露宿醒來時觸發（使用者 2026-12-11：「改成露宿或在外面睡覺時才觸發」）。

設計書 docs/content/EVENTS_CITY.md 那一件的「在哪、條件」一行要寫觸發點 `sleep_out`（和同一節其他露宿事件同一個寫法）；
沒寫時轉換器只看到地名，觸發點落到街頭範圍的預設（enter_block、walk），人在街上走路就醒來多一件外套。
不依賴 out/：直接讀設計書那一行，交給 ev_where.parse_where。
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib.ev_names import Names  # noqa: E402
from lib.ev_where import parse_where  # noqa: E402
from tests.helpers import ROOT  # noqa: E402
from tests import test_ev_26a  # noqa: E402


def _line(event_id: str) -> str:
    with open(os.path.join(ROOT, 'docs', 'content', 'EVENTS_CITY.md'), encoding='utf-8') as f:
        text = f.read()
    head = text.index(f'（`{event_id}`）')
    m = re.search(r'^- \*\*在哪、條件\*\*：(.+)$', text[head:], re.M)
    assert m, event_id
    return m.group(1)


class SleepCoatTrigger(unittest.TestCase):
    def test_coat_only_fires_on_sleep_out(self):
        w = parse_where(_line('ev_st_sleep_coat'), 'street', Names(), test_ev_26a.D)
        self.assertEqual(w.triggers, ['sleep_out'])
        self.assertEqual(sorted(w.where.get('district', [])), ['hive', 'kabuki42', 'sakuramachi'])

    def test_same_section_events_agree(self):
        for eid in ('ev_st_sleep_robbed', 'ev_st_sleep_strippers'):
            w = parse_where(_line(eid), 'street', Names(), test_ev_26a.D)
            self.assertEqual(w.triggers, ['sleep_out'], eid)


if __name__ == '__main__':
    unittest.main()

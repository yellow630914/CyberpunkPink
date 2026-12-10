"""0cg：出身線的開頭是 door（走出家門才開）；轉換器讀 `door` 與「開頭的相遇」欄（dev/work/0cg-origin-doorstep.md）。

不依賴 out/ 與正式包：parse_start 單元，加上直接讀設計書 docs/content/QUESTS.md 的七條出身線。
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib import md  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx  # noqa: E402
from lib.q_parse import sections  # noqa: E402
from lib.q_place import Places  # noqa: E402

NAMES = Names()
NAMES.places = Places(NAMES)
RULES = build_rules(NAMES)
ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']


def cx(door_text=''):
    c = Cx(NAMES, RULES, npc=None, prefix='org_hive')
    c.line_id = 'org_hive'
    c.short = 'hive'
    c.places = NAMES.places
    c.districts = []
    c.start_note = ''
    c.door_text = door_text
    return c


class ParseDoor(unittest.TestCase):
    def test_door_kind_and_text(self):
        probs = []
        s = quests.parse_start('`door`；條件：`has_perk { perk: origin_hive }`。', cx('門口有人。'), probs, [])
        self.assertEqual(s, {'kind': 'door', 'text': '門口有人。', 'requires': {'has_perk': {'perk': 'origin_hive'}}})
        self.assertFalse([p for p in probs if p.get('hold')])

    def test_door_without_text_has_no_text_key(self):
        s = quests.parse_start('`door`；條件：`has_perk { perk: origin_hive }`。', cx(), [], [])
        self.assertEqual(s['kind'], 'door')
        self.assertNotIn('text', s)

    def test_door_inside_a_word_is_not_a_kind(self):
        # 「tg_outdoor」是傾向標籤的 id，不是 door 開頭；第一個種類字樣是 rogue
        s = quests.parse_start('`rogue`；條件：`wall_crossed`；`tendency_tag { tag: tg_outdoor }`；信譽有號。', cx(), [], [])
        self.assertEqual(s['kind'], 'rogue')
        self.assertNotIn('text', s)

    def test_start_kind_prefix_form(self):
        s = quests.parse_start('`start.kind: door`；條件：`has_perk { perk: origin_hive }`', cx('字'), [], [])
        self.assertEqual(s['kind'], 'door')
        self.assertEqual(s['text'], '字')


class OriginSections(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        doc = sections(md.load(os.path.join(quests.ROOT, 'docs/content/QUESTS.md')))
        cls.secs = {re.match(r'`([a-z0-9_]+)`', s.fields['系列 id'][1]).group(1): s for s in doc if '系列 id' in s.fields and s.fields['系列 id'][1].startswith('`')}

    def test_seven_origin_lines_are_door_with_a_meeting_text(self):
        for o in ORIGINS:
            sec = self.secs[f'org_{o}']
            self.assertIn('door', sec.fields['開頭'][1], o)
            text = sec.fields['開頭的相遇'][1]
            self.assertTrue(0 < len(text) <= 120, f'{o}：開頭的相遇 {len(text)} 字')
            self.assertNotIn('`', text, o)

    def test_week1_stays_auto(self):
        self.assertIn('auto', self.secs['org_week1'].fields['開頭'][1])


if __name__ == '__main__':
    unittest.main()

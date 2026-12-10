"""0cw：出身線的 door 開頭寫「找你的人」（`door`（找你的人：名字））；轉換器把它讀成 start.npc（dev/work/0cw-opening-narration.md）。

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
# 使用者 2026-12-10（0cw）：蜂巢與企業是阿蓮，車族瑪拉，歡場夢露，舊港陸伯，櫻町千早，地下伊萊莎
EXPECTED = {
    'hive': 'npc_lian', 'corp': 'npc_lian', 'nomad': 'npc_mara', 'pleasure': 'npc_monroe',
    'oldport': 'npc_lubo', 'sakura': 'npc_chihaya', 'under': 'npc_eliza_varga',
}


def cx(door_text=''):
    c = Cx(NAMES, RULES, npc=None, prefix='org_hive')
    c.line_id = 'org_hive'
    c.short = 'hive'
    c.places = NAMES.places
    c.districts = []
    c.start_note = ''
    c.door_text = door_text
    return c


class ParseDoorNpc(unittest.TestCase):
    def test_door_with_who_is_looking_for_you(self):
        probs = []
        s = quests.parse_start('`door`（找你的人：阿蓮）；條件：`has_perk { perk: origin_hive }`。', cx('門口有人。'), probs, [])
        self.assertEqual(s, {'kind': 'door', 'text': '門口有人。', 'npc': 'npc_lian', 'requires': {'has_perk': {'perk': 'origin_hive'}}})
        self.assertEqual(probs, [])

    def test_both_middle_dots_and_npc_id(self):
        for paren in ('找你的人：伊萊莎·瓦爾加', '找你的人：伊萊莎・瓦爾加', '找你的人：`npc_eliza_varga`', '找你的人: 伊萊莎'):
            probs = []
            s = quests.parse_start(f'`door`（{paren}）；條件：`has_perk {{ perk: origin_under }}`。', cx(), probs, [])
            self.assertEqual(s.get('npc'), 'npc_eliza_varga', paren)
            self.assertEqual(probs, [], paren)

    def test_unknown_person_is_a_dict_miss_and_no_npc(self):
        probs = []
        s = quests.parse_start('`door`（找你的人：沒這個人）；條件：`has_perk { perk: origin_hive }`。', cx(), probs, [])
        self.assertNotIn('npc', s)
        self.assertEqual(s['requires'], {'has_perk': {'perk': 'origin_hive'}})
        self.assertEqual([(p['class'], p['hold']) for p in probs], [('dict-miss', True)])
        self.assertIn('沒這個人', probs[0]['reason'])

    def test_door_without_paren_has_no_npc(self):
        s = quests.parse_start('`door`；條件：`has_perk { perk: origin_hive }`。', cx(), [], [])
        self.assertNotIn('npc', s)

    def test_who_paren_is_only_for_door(self):
        # block 開頭的括號照舊是場所，不讀「找你的人」
        s = quests.parse_start('`block`（找你的人：阿蓮）；條件：`has_perk { perk: origin_hive }`。', cx(), [], [])
        self.assertNotIn('npc', s)


class OriginSections(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        doc = sections(md.load(os.path.join(quests.ROOT, 'docs/content/QUESTS.md')))
        cls.secs = {re.match(r'`([a-z0-9_]+)`', s.fields['系列 id'][1]).group(1): s for s in doc if '系列 id' in s.fields and s.fields['系列 id'][1].startswith('`')}

    def test_seven_origin_lines_name_who_is_looking_for_you(self):
        for o, npc in EXPECTED.items():
            sec = self.secs[f'org_{o}']
            probs = []
            s = quests.parse_start(sec.fields['開頭'][1], cx(sec.fields['開頭的相遇'][1]), probs, [])
            self.assertEqual(s['kind'], 'door', o)
            self.assertEqual(s.get('npc'), npc, o)
            self.assertEqual(s['requires'], {'has_perk': {'perk': f'origin_{o}'}}, o)
            self.assertFalse([p for p in probs if p.get('hold')], o)


if __name__ == '__main__':
    unittest.main()

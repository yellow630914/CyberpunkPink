"""0co：阿蓮線第一次走進阿蓮雜貨才開頭（block）、「開頭的相遇」欄 block 也讀；桃桃七號全天班（站位「顧店」）。

不依賴 out/ 與正式包：parse_start 單元，加上直接讀設計書 docs/content/QUESTS.md、docs/world/NPCS.md（dev/work/0co-origin-followups.md）。
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
import world_haunts  # noqa: E402
from lib import md  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx  # noqa: E402
from lib.q_parse import sections  # noqa: E402
from lib.q_place import Places  # noqa: E402

NAMES = Names()
NAMES.places = Places(NAMES)
RULES = build_rules(NAMES)
SEGMENTS = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']


def cx(text=''):
    c = Cx(NAMES, RULES, npc=None, prefix='fx_lian')
    c.line_id = 'fx_lian'
    c.short = 'lian'
    c.places = NAMES.places
    c.districts = []
    c.start_note = ''
    c.door_text = text
    return c


class BlockStartText(unittest.TestCase):
    def test_block_reads_the_meeting_text(self):
        s = quests.parse_start('`block`；信譽無名；蜂巢・天井市場（阿蓮雜貨）。', cx('阿蓮抬起頭，問你吃飯了沒。'), [], [])
        self.assertEqual(s['kind'], 'block')
        self.assertEqual(s['block'], 'b_hive_atrium')
        self.assertEqual(s['facility'], 'F1')
        self.assertEqual(s['text'], '阿蓮抬起頭，問你吃飯了沒。')

    def test_block_without_the_field_has_no_text(self):
        s = quests.parse_start('`block`；信譽無名；蜂巢・天井市場（阿蓮雜貨）。', cx(), [], [])
        self.assertEqual(s['kind'], 'block')
        self.assertNotIn('text', s)

    def test_other_kinds_do_not_read_the_field(self):
        s = quests.parse_start('`auto`；信譽無名。', cx('不該出現'), [], [])
        self.assertEqual(s['kind'], 'auto')
        self.assertNotIn('text', s)


class RealDocs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        doc = sections(md.load(os.path.join(quests.ROOT, 'docs/content/QUESTS.md')))
        cls.secs = {re.match(r'`([a-z0-9_]+)`', s.fields['系列 id'][1]).group(1): s for s in doc if '系列 id' in s.fields and s.fields['系列 id'][1].startswith('`')}

    def test_fx_lian_opens_when_walking_into_the_shop(self):
        sec = self.secs['fx_lian']
        self.assertIn('block', sec.fields['開頭'][1])
        self.assertNotIn('auto', sec.fields['開頭'][1])
        self.assertIn('阿蓮雜貨', sec.fields['開頭'][1])
        text = sec.fields['開頭的相遇'][1]
        self.assertTrue(0 < len(text) <= 120, f'開頭的相遇 {len(text)} 字')
        self.assertNotIn('`', text)

    def test_fx_lian_start_parses_to_block_with_text(self):
        sec = self.secs['fx_lian']
        c = cx(sec.fields['開頭的相遇'][1])
        c.start_note = sec.fields['開頭的說明'][1]
        probs = []
        s = quests.parse_start(sec.fields['開頭'][1], c, probs, [])
        self.assertEqual((s['kind'], s['block'], s.get('facility')), ('block', 'b_hive_atrium', 'F1'))
        self.assertTrue(s['text'])
        self.assertFalse([p for p in probs if p.get('hold')])

    def test_origin_lines_say_skip_is_once_per_game_day(self):
        for o in ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']:
            note = self.secs[f'org_{o}'].fields['開頭的說明'][1]
            self.assertIn('當天不再問', note, o)
            self.assertNotIn('下次出門再問', note, o)


class PeachHaunts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        doc = md.load(os.path.join(quests.ROOT, 'docs/world/NPCS.md'))
        cls.rows = [r for r in world_haunts.parse_fixed(doc) if r['npc'] == 'npc_peachy_7']

    def test_one_row_all_segments_on_the_shop_and_hosting(self):
        self.assertEqual(len(self.rows), 1)
        r = self.rows[0]
        self.assertEqual((r['block'], r['facility']), ('b_hive_atrium', 'F2'))
        self.assertEqual(sorted(r['time']), sorted(SEGMENTS))
        self.assertFalse(r.get('weekday'))
        self.assertEqual(r['post'], 'host')

    def test_haunt_shape_has_post_host_and_no_weekday(self):
        h = world_haunts.haunt_of(self.rows[0], {'b_hive_atrium': {'district': 'hive'}})
        self.assertEqual(h['post'], 'host')
        self.assertEqual(sorted(h['time']), sorted(SEGMENTS))
        self.assertNotIn('weekday', h)


if __name__ == '__main__':
    unittest.main()

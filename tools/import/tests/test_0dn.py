"""0dn：第一週 ④a 的「帶潛：」一行轉成 netfight.escort；④ 的兩個選項「下去打（`has_bridge`）」「在旁邊看中間人打（沒有 `has_bridge`）」轉成互斥的條件；
地下層出身線 ③「跟她下去（`has_deck`）」轉成條件 has_deck（dev/work/0dn-week1-escort-dive.md；dev/adr/0099）。
直接讀設計書（docs/content/QUESTS.md）轉換，不依賴 out/ 與正式包；不變式 2920～2921。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import player_text as pt  # noqa: E402
import quests  # noqa: E402
from lib.q_lang import Cx, parse_requires  # noqa: E402
from lib.q_node import read_escort  # noqa: E402

_CACHE: dict = {}


def converted() -> dict:
    if not _CACHE:
        r = quests.convert()
        content = {'quest': r['entries']}
        pt._quest_design_note_pass(content, [], {}, [])
        _CACHE['quests'] = {q['id']: q for q in content['quest']}
        _CACHE['problems'] = r['unresolved'] + r['held']
    return _CACHE['quests']


def node(qid: str, nid: str) -> dict:
    return next(n for n in converted()[qid]['nodes'] if n['id'] == nid)


class ReadEscort(unittest.TestCase):
    def test_full_line(self):
        probs: list = []
        e = read_escort('第一個中間人（`$pc.fixer_npc`）帶沒有甲板的主角；借來的位置 II 級、防火牆 12，裝著甲（`cs_a_1`）、乙（`cs_b_1`）、甲（`cs_a_1`）。', probs, 'q ④')
        self.assertEqual(e, {'by': '$pc.fixer_npc', 'grade': 2, 'firewall': 12, 'constructs': ['cs_a_1', 'cs_b_1']})
        self.assertEqual(probs, [])

    def test_npc_and_defaults(self):
        # 帶的人可以是固定的 NPC；沒寫等級、防火牆時不寫（引擎預設 I 級、防火牆 10）
        probs: list = []
        self.assertEqual(read_escort('喬（`npc_joe`）帶你，借你光刃（`cs_blade`）。', probs, 'q ④'), {'by': 'npc_joe', 'constructs': ['cs_blade']})
        self.assertEqual(probs, [])

    def test_missing_parts_are_problems(self):
        for text in ('中間人帶你潛，借你入門手槍（`cs_starter_pistol_1`）。', '第一個中間人（`$pc.fixer_npc`）帶你潛。'):
            probs: list = []
            self.assertIsNone(read_escort(text, probs, 'q ④'), text)
            self.assertEqual([(p['class'], p['hold']) for p in probs], [('field-mismatch', False)], text)


class BareKindNegation(unittest.TestCase):
    """沒有參數的條件種類寫「有／沒有 `kind`」：條件成立／不成立（{ kind: true／false }，引擎把 false 轉成 not），不是旗標。"""

    def test_has_and_not(self):
        cx = Cx(None, [])   # 這幾種寫法用不到名字字典
        self.assertEqual(parse_requires('沒有 `has_bridge`', cx), ({'has_bridge': False}, []))
        self.assertEqual(parse_requires('有 `has_bridge`', cx), ({'has_bridge': True}, []))
        self.assertEqual(parse_requires('`has_bridge`', cx), ({'has_bridge': True}, []))

    def test_flags_unchanged(self):
        cx = Cx(None, [])   # 這幾種寫法用不到名字字典
        self.assertEqual(parse_requires('沒有 `q_t_seen`', cx), ({'flags_none': ['q_t_seen']}, []))
        self.assertEqual(parse_requires('有 `q_t_seen`', cx), ({'flags': ['q_t_seen']}, []))


class WeekOneFour(unittest.TestCase):
    def test_choice_two_options(self):
        n = node('org_week1', '4')
        self.assertEqual(n['kind'], 'choice')
        self.assertEqual([(o['label'], o.get('requires')) for o in n['options']], [('下去打', {'has_bridge': True}), ('在旁邊看中間人打', {'has_bridge': False})])
        self.assertEqual(n['options'][0]['success'], {'set_flags': ['org_week1_pick_net']})
        watch = n['options'][1]['success']
        self.assertEqual(watch['set_flags'], ['org_week1_net'])
        self.assertEqual(watch['xp'], 5)
        for w in ('感載', '餘韻', '閃斷', '同步檔位', '追蹤度', '拔線'):
            self.assertIn(w, watch['text'])
        self.assertTrue(watch['text'].startswith('$pc.fixer_npc把自己接上那座子網'))   # 0e2：帶出身中間人的名字的代號，引擎顯示時換成名字
        self.assertNotIn('netfight', n)

    def test_netfight_escort_in_4a(self):
        n = node('org_week1', '4a')
        self.assertEqual(n['kind'], 'netfight')
        self.assertEqual(n['requires'], {'flags': ['org_week1_pick_net']})
        self.assertEqual(n['netfight']['escort'], {'by': '$pc.fixer_npc', 'grade': 1, 'firewall': 10, 'constructs': ['cs_starter_pistol_1', 'cs_support_hotline_1']})
        self.assertEqual([f['en'] for f in n['netfight']['foes']], ['en_lace_white_lamp', 'en_lace_pink_maid'])
        self.assertEqual(n['success'], {'set_flags': ['org_week1_net'], 'xp': 5})

    def test_escort_line_not_in_text(self):
        n = node('org_week1', '4a')
        self.assertNotIn('帶潛：', n['text'])
        self.assertNotIn('`', n['text'])
        self.assertIn('$pc.fixer_npc帶你潛', n['text'])   # 0e2

    def test_no_problem_for_the_lines(self):
        converted()
        mine = [p for p in _CACHE['problems'] if p.get('id') in ('org_week1', 'org_under') and p.get('class') != 'approx']
        self.assertEqual(mine, [])


class UnderThree(unittest.TestCase):
    def test_follow_her_needs_deck(self):
        opts = node('org_under', '3')['options']
        down = next(o for o in opts if o['label'] == '跟她下去')
        self.assertEqual(down['requires'], {'has_deck': True})
        stay = next(o for o in opts if o['label'] == '守著身體')
        self.assertNotIn('requires', stay)


if __name__ == '__main__':
    unittest.main()

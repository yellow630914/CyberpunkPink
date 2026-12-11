"""0hz②／0i0：動手檢定的基本功可以由設計書覆蓋；結局的「設計備註」括號搬進走到它的任務點。
來源：dev/work/0hz-0i0.md。規格：COMMISSIONS 2.3 節（動手的基本功不用威嚇）、DATA 14.4 節（design_note 只給 AI 與編輯器看）。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import player_text  # noqa: E402
from lib import q_embed  # noqa: E402


class TestHandBasic(unittest.TestCase):
    def test_reads_skill_name(self):
        self.assertEqual(q_embed._hand_basic('現實：沒有主遭遇。站上牆上的保險櫃，撬開它。動手：機械（標準 DC）。'), 'mechanics')
        self.assertEqual(q_embed._hand_basic('動手：介面'), 'interface')

    def test_none_when_absent_or_unknown(self):
        self.assertIsNone(q_embed._hand_basic('現實：站上牆上的保險櫃，威嚇一次。'))
        self.assertIsNone(q_embed._hand_basic('動手：不存在的功夫'))


class TestEndingNotes(unittest.TestCase):
    def _content(self):
        return {'quest': [{
            'id': 'q_t', 'nodes': [
                {'id': 'a', 'options': [{'label': 'x', 'success': {'complete': 'end1'}}, {'label': 'y', 'success': {'complete': 'end2'}}]},
                {'id': 'b', 'text': '別的點'},
            ],
            'endings': [
                {'id': 'end1', 'title': '甲', 'reward': {'text': '收尾（工單 0i0 設計備註：寫法：結尾留一句她沒有回頭）。'}},
                {'id': 'end2', 'title': '乙', 'reward': {'text': '（工單 0i0 設計備註：只有設計）'}},
                {'id': 'end3', 'title': '丙', 'reward': {'text': '沒人走到（工單 0i0 設計備註：孤兒）'}},
            ]}]}

    def test_moves_to_completing_node(self):
        c = self._content()
        notes: list = []
        stat: dict = {}
        player_text._quest_ending_note_pass(c, notes, stat)
        q = c['quest'][0]
        self.assertNotIn('設計備註', q['endings'][0]['reward']['text'])
        self.assertEqual(q['endings'][0]['reward']['text'], '收尾。')
        self.assertNotIn('text', q['endings'][1]['reward'])   # 只剩括號：整格拿掉
        self.assertIn('〔結局「甲」〕 （工單 0i0 設計備註：寫法：結尾留一句她沒有回頭）', q['nodes'][0]['design_note'])
        self.assertIn('〔結局「乙」〕', q['nodes'][0]['design_note'])
        self.assertNotIn('design_note', q['nodes'][1])

    def test_orphan_goes_to_devnotes(self):
        c = self._content()
        notes: list = []
        player_text._quest_ending_note_pass(c, notes, {})
        self.assertEqual([n['path'] for n in notes], ['endings/end3/reward/text'])
        self.assertNotIn('設計備註', c['quest'][0]['endings'][2]['reward']['text'])


if __name__ == '__main__':
    unittest.main()

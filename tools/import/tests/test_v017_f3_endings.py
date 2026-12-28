"""v0.1.7 F3：結局的字分成敘事與規格字（ending_text.split_ending；player_text._quest_ending_spec_pass）。
敘事留在 reward.text（給玩家看、進寫正文的請求）；物品、等級、加減、效果出處搬進走到那個結局的任務點的 design_note。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import player_text  # noqa: E402
from ending_text import split_ending  # noqa: E402

PACK = os.path.join(IMPORT, '..', '..', 'engine', 'packs', 'base', 'pack.json')


class TestSplit(unittest.TestCase):
    def test_story_only_is_untouched(self):
        for t in ('何伯把舊電梯換下來的一顆齒輪送你。', '她送信的腳步比以前更輕了。', '那條手臂的零件一件一件歸位，他說：「好感 80 也沒有這麼好。」'):
            self.assertEqual(split_ending(t), (t, []))

    def test_spec_only_leaves_nothing(self):
        self.assertEqual(split_ending('獨特零件「小夜燈」（II）')[0], '')
        self.assertEqual(split_ending('作廢。')[0], '')

    def test_mixed(self):
        self.assertEqual(split_ending('喬留隊；她拆下來的星旗零件（獨特零件「十九歲」，II）交給你。'), ('喬留隊；她拆下來的星旗零件交給你。', ['獨特零件「十九歲」，II']))
        new, spec = split_ending('她在店裡升為領班，一次現金 +500（半夢的委託報酬 +10% 的差額）')
        self.assertEqual(new, '她在店裡升為領班。')
        self.assertEqual(len(spec), 2)
        self.assertEqual(split_ending('夜鶯拿你的報告把牆補得更密，報酬：V 級晶片「夜曲 first light」')[0], '夜鶯拿你的報告把牆補得更密。')


class TestPass(unittest.TestCase):
    def test_moves_to_completing_node(self):
        c = {'quest': [{'id': 'q', 'nodes': [{'id': 'a', 'success': {'complete': 'e'}}, {'id': 'b'}],
                        'endings': [{'id': 'e', 'title': '甲', 'reward': {'text': '燈站到了頂點；獨特零件「四十次」（II）', 'xp': 5}}]}]}
        player_text._quest_ending_spec_pass(c, [], {})
        q = c['quest'][0]
        self.assertEqual(q['endings'][0]['reward'], {'text': '燈站到了頂點。', 'xp': 5})
        self.assertEqual(q['nodes'][0]['design_note'], '〔結局「甲」〕 II；獨特零件「四十次」')
        self.assertNotIn('design_note', q['nodes'][1])


class TestPack(unittest.TestCase):
    def test_no_spec_left_in_pack(self):
        with open(PACK, encoding='utf-8') as f:
            quests = json.load(f)['content']['quest']
        bad = [(q['id'], e['id'], e['reward']['text']) for q in quests for e in (q.get('endings') or [])
               if (e.get('reward') or {}).get('text') and re.search(r'獨特(零件|義體|軟體)|（I{1,3}|[+＋]\s*\d|×\s*0|設計備註|的效果|構裝', e['reward']['text'])]
        self.assertEqual(bad, [])


if __name__ == '__main__':
    unittest.main()

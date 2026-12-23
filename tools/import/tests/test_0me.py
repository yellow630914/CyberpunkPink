"""0me：任務匯入的四處轉換（dev/work/fix-2026-12-23.md 第三波 0me 列；dev/reports/verify/V-C5.md 146、151、153、166）。

146 任務文字的「主角」換成「你」、166 任務點標題的段號拿掉（player_text.py）；
151 「feed（人名）「…」」轉成結果的 feed（lib/q_lang.py）；153 選項名只有整個被「」包住才拆括號（quests.py）。
"""
import collections
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import player_text  # noqa: E402
import quests  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx, parse_outcome  # noqa: E402
from lib.q_parse import RawNode  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)


def _cx():
    cx = Cx(NAMES, RULES, prefix='fx_t')
    cx.line_id = 'fx_t'
    return cx


def _choice(*lines: str):
    nd = RawNode(line=1, num='2', title='測試', head='｜kind：`choice`。',
                 body=[(2, 3, '選項：')] + [(3 + i, 3, '- ' + t) for i, t in enumerate(lines)])
    probs: list = []
    return quests.convert_node(nd, _cx(), probs, False, collections.Counter(), None), probs


class Feed(unittest.TestCase):
    def test_feed_becomes_outcome_feed_and_leaves_text(self):
        out, probs, _ = parse_outcome('敘述：她笑了。feed（阿蓮）「今晚的麵多下了一把。」', _cx())
        self.assertEqual(out['feed'], {'who': 'npc_lian', 'as': 'party', 'text': '今晚的麵多下了一把。'})
        self.assertNotIn('feed', out.get('text', ''))
        self.assertIn('她笑了', out['text'])
        self.assertEqual(probs, [])

    def test_feed_only_sentence_leaves_no_text(self):
        out, _, _ = parse_outcome('敘述：feed（阿蓮）「書送到了。」', _cx())
        self.assertNotIn('text', out)
        self.assertEqual(out['feed']['text'], '書送到了。')

    def test_unknown_name_is_reported(self):
        _, probs, _ = parse_outcome('feed（查無此人）「嗯。」', _cx())
        self.assertTrue(any(p['class'] == 'dict-miss' for p in probs))


class Label(unittest.TestCase):
    def test_quote_at_end_is_kept(self):
        node, _ = _choice('說「週年快樂」：成功：沉溺 +1。', '「好」：成功：沉溺 +1。')
        self.assertEqual([o['label'] for o in node['options']], ['說「週年快樂」', '好'])


class PlayerText(unittest.TestCase):
    def test_protagonist_becomes_you_and_step_mark_dropped(self):
        content = {'quest': [{'id': 'q', 'nodes': [{'id': '1', 'title': '② 請假', 'text': '她看著主角。',
                                                     'design_note': '主角要是持約人。'}]}]}
        player_text.clean_pack_content(content, [], [])
        n = content['quest'][0]['nodes'][0]
        self.assertEqual(n['title'], '請假')
        self.assertEqual(n['text'], '她看著你。')
        self.assertEqual(n['design_note'], '主角要是持約人。')


if __name__ == '__main__':
    unittest.main()

"""0de：戰敗事件 tags 只收像標籤的字（dev/work/0de-defeat-tags.md）。

tags_of 單元＋直接讀設計書 docs/content/DEFEAT_EVENTS.md 轉一遍，不依賴 out/ 與正式包。
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import defeat  # noqa: E402

FIVE = ('df_arrest_kunlun', 'df_lab_sanatorium', 'df_lab_field', 'df_triage_members', 'df_pow_lonestar')


class TagsOf(unittest.TestCase):
    def test_keeps_tag_shapes(self):
        self.assertEqual(defeat.tags_of('`pc_unwilling`、`tendency:支配`（說明）、`male_partner`'), ['pc_unwilling', 'tendency:支配', 'male_partner'])
        self.assertEqual(defeat.tags_of('`tendency:窺視`、扮相 `哥德`'), ['tendency:窺視', '哥德'])

    def test_drops_non_tags(self):
        self.assertEqual(defeat.tags_of('`female_partner`。關掉時 `$b` 換人，`gate: ai`，`style:畫報系`'), ['female_partner'])
        self.assertEqual(defeat.tags_of('`tendency:<標籤>`、`$a`、`a b`、`tendency:`'), [])


class FromDoc(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = defeat.convert()
        cls.tags = {e['id']: e.get('tags', []) for e in r['entries'] + [h['entry'] for h in r['held'] if 'entry' in h]}

    def test_no_event_has_non_tag(self):
        bad = [(i, t) for i, ts in self.tags.items() for t in ts if not defeat._TAG_SHAPE.match(t)]
        self.assertEqual(bad, [])

    def test_five_events_clean(self):
        for i in FIVE:
            self.assertIn(i, self.tags)
            self.assertFalse([t for t in self.tags[i] if re.search(r'[$\s]|^style:', t)], i)
        self.assertEqual(self.tags['df_triage_members'], ['tendency:溺愛', 'female_partner'])


if __name__ == '__main__':
    unittest.main()

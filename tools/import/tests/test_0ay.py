"""0ay：任務選項的標籤只放玩家看的字（沒有反引號、旗標 id、「成功：」「失敗：」）。

前提：out/ 已經跑過 build_all（要 quest.json）。標籤同時是日誌與存檔記「選了哪一個」的鍵（engine/src/features/quest/run.ts）。
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib import pack  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
FLAG = re.compile(r'[a-z][a-z0-9]*_[a-z0-9_]+')
DESIGN = re.compile(r'成功\s*[：:]|失敗\s*[：:]|^成功$|^失敗$|^有\s|立起|設\s*`')


class TestLabels(unittest.TestCase):
    def test_no_design_text_in_any_label(self):
        es, _ = pack.read_kind(OUT, 'quest')
        bad = []
        for q in es:
            for n in q.get('nodes', []):
                for o in n.get('options', []):
                    lab = o['label']
                    if '`' in lab or FLAG.search(lab) or DESIGN.search(lab):
                        bad.append((q['id'], n['id'], lab))
        self.assertEqual(bad, [])

    def test_hizakura_flag_becomes_requires(self):
        es, _ = pack.read_kind(OUT, 'quest')
        q = next(e for e in es if e['id'] == 'fc_hizakura')
        n = next(x for x in q['nodes'] if x['id'] == '5a')
        o = n['options'][0]
        self.assertEqual(o['label'], '照實說（已調校）')
        self.assertEqual(o['requires'], {'flags': ['fc_hizakura_tuned']})
        self.assertIn('fc_hizakura_end_retainer', o['success']['set_flags'])

    def test_fail_bullet_is_the_fail_branch(self):
        es, _ = pack.read_kind(OUT, 'quest')
        q = next(e for e in es if e['id'] == 'bq_zero')
        n = next(x for x in q['nodes'] if x['id'] == 'bq_zero_3')
        self.assertEqual(len(n['options']), 2)
        self.assertIn('bq_zero_end_quiet', n['options'][0]['fail']['set_flags'])

    def test_story_flag_variants_take_the_ending_name(self):
        es, _ = pack.read_kind(OUT, 'quest')
        q = next(e for e in es if e['id'] == 'bq_yuzu')
        n = next(x for x in q['nodes'] if x['id'] == 'bq_yuzu_4')
        self.assertEqual([o['label'] for o in n['options']], ['都可以', '黑色的禮服'])
        self.assertEqual(n['options'][0]['requires'], {'flags': ['bq_yuzu_end_both']})

    def test_fight_option_keeps_its_name(self):
        es, _ = pack.read_kind(OUT, 'quest')
        q = next(e for e in es if e['id'] == 'fc_nectar')
        n = next(x for x in q['nodes'] if x['id'] == '2c')
        self.assertEqual([o['label'] for o in n['options']], ['說你夢遊', '戰鬥'])


if __name__ == '__main__':
    unittest.main()

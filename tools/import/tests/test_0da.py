"""0da：cp_shiori 4a 的判定難度進 check.dc_if、台詞與機制分開；bq_rin_1 的頓號分支句改成「或」（dev/work/0da-shiori-rin.md）。
直接讀設計書（docs/content/QUESTS.md、BOND_QUESTS.md）轉換，不依賴 out/ 與正式包；不變式 2913。"""
import itertools
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import player_text as pt  # noqa: E402
import quests  # noqa: E402

_CACHE: dict = {}


def converted() -> dict:
    if not _CACHE:
        r = quests.convert()
        content = {'quest': r['entries']}
        pt._quest_design_note_pass(content, [], {}, [])
        _CACHE.update({q['id']: q for q in content['quest']})
    return _CACHE


def node(qid: str, nid: str) -> dict:
    return next(n for n in converted()[qid]['nodes'] if n['id'] == nid)


def dc_of(check: dict, flags: set) -> int:
    """引擎的規則：dc_if 由上而下第一個成立的取代 dc（沒有就是 dc）。"""
    for d in check.get('dc_if', []):
        req = d['requires']
        if set(req.get('flags', [])) <= flags and not (set(req.get('flags_none', [])) & flags):
            return d['dc']
    return check['dc']


class ParseDcIf(unittest.TestCase):
    def test_shapes(self):
        self.assertEqual(quests.parse_dc_if('有 `a_1` 時 DC 16'), {'requires': {'flags': ['a_1']}, 'dc': 16})
        self.assertEqual(quests.parse_dc_if('有 `a_1` 且 `b_2` 時 DC 14'), {'requires': {'flags': ['a_1', 'b_2']}, 'dc': 14})
        self.assertEqual(quests.parse_dc_if('有 `a_1` 且 沒有 `b_2` 時 DC 13'), {'requires': {'flags': ['a_1'], 'flags_none': ['b_2']}, 'dc': 13})
        self.assertEqual(quests.parse_dc_if('沒有 `a_1` 時 DC 21'), {'requires': {'flags_none': ['a_1']}, 'dc': 21})

    def test_not_guessed(self):
        # 頓號並列（且還是或沒寫）、不是旗標的條件、沒有 DC 數字：不讀成 dc_if
        for s in ('有 `a_1`、`b_2` 時 DC 14', '詩織親密度 60 以上時 DC 14', '有 `a_1` 時 DC −3', '交涉 DC 19', '有 `a_1` 時 DC'):
            self.assertIsNone(quests.parse_dc_if(s), s)


class ShioriFourA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.n = node('cp_shiori', '4a')
        cls.deal = next(o for o in cls.n['options'] if o['label'] == '談條件')
        cls.sold = next(o for o in cls.n['options'] if o['label'] == '收下他的錢 C$13,000')   # v0.1.7 F9：選項寫金額

    def test_dc_if_is_data(self):
        c = self.deal['check']
        self.assertEqual((c['attr'], c['skill'], c['dc']), ('charm', 'negotiate', 19))
        self.assertEqual(len(c['dc_if']), 11)
        for d in c['dc_if']:
            self.assertEqual(set(d), {'requires', 'dc'})
            self.assertEqual(set(d['requires']), {'flags'})
            self.assertTrue(set(d['requires']['flags']) <= {'cp_shiori_voice_lost', 'cp_shiori_policy', 'cp_shiori_reads', 'cp_shiori_fought'})

    def test_dc_matches_additive_text(self):
        """原文的加減：policy −3、reads −2、fought +2、接在公開直播失敗之後（voice_lost）+3；沒有 policy 走不到 voice_lost 那一條路。"""
        delta = {'cp_shiori_policy': -3, 'cp_shiori_reads': -2, 'cp_shiori_fought': 2, 'cp_shiori_voice_lost': 3}
        names = list(delta)
        n = 0
        for r in range(len(names) + 1):
            for combo in itertools.combinations(names, r):
                s = set(combo)
                if 'cp_shiori_voice_lost' in s and 'cp_shiori_policy' not in s:
                    continue   # 走不到（私下交易接在公開直播失敗之後時只有有 policy 才走）
                self.assertEqual(dc_of(self.deal['check'], s), 19 + sum(delta[x] for x in s), sorted(s))
                n += 1
        self.assertEqual(n, 12)

    def test_outcome_lines_each_branch(self):
        s, f = self.deal['success'], self.deal['fail']
        self.assertEqual(s['set_flags'], ['cp_shiori_end_deal'])
        self.assertTrue(s['text'].startswith('他簽了名'))
        self.assertIn('詩織在樓上的窗口看完了整件事', s['text'])
        self.assertEqual(f['set_flags'], ['cp_shiori_deal_failed'])
        self.assertNotIn('text', f)
        self.assertEqual([t['requires'] for t in f['text_if']], [{'flags': ['cp_shiori_onair']}, {'flags_none': ['cp_shiori_onair']}])
        self.assertIn('詩織自己下了樓', f['text_if'][0]['text'])
        self.assertTrue(f['text_if'][1]['text'].startswith('他請主角下車'))
        self.assertIn('他要你勸她回家', self.sold['success']['text'])

    def test_text_is_story_and_mechanics_in_design_note(self):
        t, dn = self.n['text'], self.n['design_note']
        for bad in ('−3', '−2', '+2', '+3', '風向', '`'):
            self.assertNotIn(bad, t)
        self.assertNotIn('DC', t)   # 0me（V-C5 C5-161）：本文的「交涉（魅力）DC 19」是設計註記，拿掉；DC 在選項的檢定與 design_note
        for want in ('有 `cp_shiori_policy` 時 DC −3', '有 `cp_shiori_reads` 時 DC −2', '有 `cp_shiori_fought` 時 DC +2', '有 `cp_shiori_voice_lost` 時 DC +3', '開場風向 −1'):
            self.assertIn(want, dn)
        self.assertNotIn('text_if', self.n)


class RinOne(unittest.TestCase):
    def test_comma_branch_split_as_any(self):
        n = node('bq_rin', 'bq_rin_1')
        self.assertEqual(n['text_if'], [
            {'requires': {'flags': ['fc_tokko_end_rin']}, 'text': '她說自己續任以後第一次有人願意坐後座。'},
            {'requires': {'flags_any': ['fc_tokko_end_eighth_kasumi', 'fc_tokko_end_eighth_yours']}, 'text': '她說她把總長的外套交出去之後，一個人巡了兩個月。'},
        ])
        self.assertEqual(n.get('design_note'), '〔額外 1〕 沒有成人場景。')   # 0h1：隊友反應的「沒有成人場景」備註搬進 design_note，其餘沒有設計說明
        self.assertNotIn('有 `', n['text'])
        self.assertTrue(n['text'].startswith('凜把另一頂安全帽丟給主角'))


if __name__ == '__main__':
    unittest.main()

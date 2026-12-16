"""0iu-B：選項名字不帶 🔞（遊戲裡選項上的 🔞 由引擎依「選了會不會開成人場景」給，不寫在名字上；使用者 2026-12-16）。
設計書的 🔞 是給作者看的記號：轉換器把選項名字開頭的 🔞 拿掉；歡場代班選項本身不進場景，設計書也不再標。
讀 engine/packs/base/pack.json（build_all 的產出）。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from tests.helpers import ROOT  # noqa: E402


def _pack():
    p = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
    if not os.path.exists(p):
        raise unittest.SkipTest('沒有正式包')
    with open(p, encoding='utf-8') as f:
        return json.load(f)['content']


class TestOptionLabelMark(unittest.TestCase):
    def test_label_regex_strips_leading_mark_only(self):
        import re
        pat = r'^(?:[✕🔞]️?\s*)+|\s*◌$'
        self.assertEqual(re.sub(pat, '', '🔞 在半夢代班接待那位編輯').strip(), '在半夢代班接待那位編輯')
        self.assertEqual(re.sub(pat, '', '✕ 🔞 留下來').strip(), '留下來')
        self.assertEqual(re.sub(pat, '', '去帶子街 ◌').strip(), '去帶子街')

    def test_convert_option_drops_mark_from_label(self):
        from lib.q_lang import Cx
        cx = Cx(None, [])
        cx.line_id = 'org_test'
        for text, want in (('🔞 留下來：成功：設 `a_flag`。', '留下來'), ('留下來：成功：設 `a_flag`。', '留下來'), ('🔞\ufe0f 留下來：成功：設 `a_flag`。', '留下來')):
            probs: list = []
            opt = quests.convert_option(quests.Item(1, None, text, True, 3), cx, probs, 'q ③')
            self.assertEqual(opt['label'], want, text)

    def test_pack_options_have_no_mark_in_label(self):
        c = _pack()
        bad = [f"{q['id']}/{n['id']}/{o['label']}" for q in c['quest'] for n in q.get('nodes', []) for o in n.get('options', []) or [] if '🔞' in str(o.get('label', ''))]
        self.assertEqual(bad, [])

    def test_org_pleasure_shift_option_is_plain(self):
        c = _pack()
        q = next(x for x in c['quest'] if x['id'] == 'org_pleasure')
        n = next(x for x in q['nodes'] if x['id'] == '3')
        self.assertEqual([o['label'] for o in n['options']], ['去帶子街', '在半夢代班接待那位編輯，要打一班人偶館的班', '在半夢陪那位編輯喝酒，坐下來聊一次，不用打工'])


class TestNunTag(unittest.TestCase):
    def test_farm_defeat_event_carries_nun_tag(self):
        c = _pack()
        e = next(x for x in c['defeat_event'] if x['id'] == 'df_farm_fields')
        self.assertIn('tendency:修女', e['tags'])

    def test_blackspring_window_option_and_absolve_line_carry_nun_tag(self):
        c = _pack()
        q = next(x for x in c['quest'] if x['id'] == 'fc_blackspring')
        n = next(x for x in q['nodes'] if x['id'] == '2b')
        self.assertEqual([o.get('tags') for o in n['options']], [['tendency:修女'], None])
        a = next(x for x in c['quest'] if x['id'] == 'rg_absolve')
        self.assertIn('tendency:修女', a['tags'])


if __name__ == '__main__':
    unittest.main()

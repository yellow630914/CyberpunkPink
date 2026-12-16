"""0bt：任務文字搬走場景標記之後不留孤立的標點；bq_mugi 第 3 步的每個選項都走得到結局（dev/work/0bt-quest-always-gate.md）。
要先跑過 tools/import/build_all.py（讀 out/ 與正式基本包）。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
sys.path.insert(0, IMPORT)

import player_text  # noqa: E402

# 孤立的標點：冒號、逗號、頓號、分號後面緊接另一個標點；句子尾巴懸著冒號或逗號；括號裡開頭或結尾是標點
ORPHAN = re.compile(r'[：；，、][ ]*[，。；：、！？]|[：，、；]\s*$|[（(]\s*[，、；：]|[，、；：]\s*[）)]')


def quest_texts(pack):
    """任務的玩家文字（不含 design_note）：(任務, 點, 欄位路徑, 字)。"""
    for q in pack['content']['quest']:
        for n in q.get('nodes', []):
            stack = [(n, [])]
            while stack:
                o, path = stack.pop()
                if isinstance(o, dict):
                    for k, v in o.items():
                        if k != 'design_note':
                            stack.append((v, path + [k]))
                elif isinstance(o, list):
                    for i, v in enumerate(o):
                        stack.append((v, path + [i]))
                elif isinstance(o, str) and path and path[-1] in ('text', 'label', 'title'):
                    yield q['id'], n['id'], '.'.join(map(str, path)), o


class NoOrphanPunctuation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.pack = json.load(f)

    def test_pack_quest_text_has_no_orphans(self):
        bad = [(q, n, p, s) for q, n, p, s in quest_texts(self.pack) if ORPHAN.search(s)]
        self.assertEqual(bad, [], f'任務文字有孤立的標點：{bad[:5]}')

    def test_known_cases(self):
        by = {(q, n, p): s for q, n, p, s in quest_texts(self.pack)}
        self.assertEqual(by[('os_selin', 'os_selin_1', 'options.0.success.text')], '主角點了鏡頭前那個，然後講不下去。')
        self.assertEqual(by[('os_baiwei', 'os_baiwei_1', 'options.0.success.text')], '主角沒有拿筆，拿起她脖子上的絲巾；主角在場景裡不問她的過去。')
        self.assertEqual(by[('os_akani', 'os_akani_1', 'options.0.success.text')], '主角替她放油、換墊片。')
        self.assertTrue(any('（第一階段的工作）' in s for (q, _n, _p), s in by.items() if q == 'org_week1'))


class TidyBrackets(unittest.TestCase):
    def test_tidy_drops_punct_at_bracket_edges(self):
        self.assertEqual(player_text._tidy('去上一班（，第一階段的工作）。'), '去上一班（第一階段的工作）。')
        self.assertEqual(player_text._tidy('去上一班（第一階段的工作，）。'), '去上一班（第一階段的工作）。')
        self.assertEqual(player_text._tidy('平常的（話，不動）。'), '平常的（話，不動）。')


class MugiEnding(unittest.TestCase):
    def test_every_option_of_step3_completes(self):
        with open(PACK, encoding='utf-8') as f:
            pack = json.load(f)
        q = next(x for x in pack['content']['quest'] if x['id'] == 'bq_mugi')
        for n in q['nodes']:
            if n['id'] in ('bq_mugi_3a', 'bq_mugi_3b'):
                for o in n['options']:
                    self.assertIn('complete', o['success'], f'{n["id"]}「{o["label"][:12]}」沒有 complete，線會停在這一步')


if __name__ == '__main__':
    unittest.main()

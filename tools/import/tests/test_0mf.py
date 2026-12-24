"""0mf：任務匯入的四處轉換（dev/work/fix-2026-12-23.md 第三波 0mf 列；dev/reports/verify/V-C6.md、V-C7.md）。

C6-075／076 「說明：…」進選項的說明；C7-009 只講某一步的標籤不算整條線的；
C7-011 npc_desc 的第二段可以不寫「`npc_desc`：」；C7-045 feed 的 audience.knows 換成人物 id（quests.py）。
"""
import collections
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx  # noqa: E402
from lib.q_parse import RawNode  # noqa: E402


class Converted(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as out:
            subprocess.run([sys.executable, os.path.join(IMPORT, 'quests.py'), '--out', out],
                           check=True, capture_output=True)
            cls.q = {}
            for root, _, files in os.walk(out):
                for f in files:
                    if not f.endswith('.json') or 'unresolved' in f:
                        continue
                    with open(os.path.join(root, f), encoding='utf-8') as fh:
                        data = json.load(fh)
                    for e in data if isinstance(data, list) else []:
                        if isinstance(e, dict) and 'nodes' in e:
                            cls.q[e['id']] = e

    def test_step_tags_are_not_line_tags(self):
        self.assertNotIn('contract_dom', self.q['bq_yuzu']['tags'])
        self.assertNotIn('tendency:服從', self.q['bq_pudding']['tags'])
        self.assertNotIn('tendency:性別流動', self.q['vl_moretti']['tags'])

    def test_second_npc_desc_without_prefix(self):
        end = next(e for e in self.q['bq_jo']['endings'] if e['id'] == 'coat')
        self.assertEqual([x['field'] for x in end['reward']['effects'] if x['kind'] == 'npc_desc'],
                         ['outfit', 'personality'])

    def test_feed_knows_is_npc_id(self):
        for q in self.q.values():
            for n in q['nodes']:
                k = ((n.get('feed') or {}).get('audience') or {}).get('knows')
                if isinstance(k, str):
                    self.assertTrue(k.startswith('npc_'), (q['id'], k))


class OptionIntro(unittest.TestCase):
    def test_intro_goes_to_option_text(self):
        nd = RawNode(line=1, num='2', title='測試', head='｜kind：`choice`。',
                     body=[(2, 3, '選項：'), (3, 3, '- 不打，偷：說明：獎品放在工具間。成功：沉溺 +1。'), (4, 3, '- 走開：成功：沉溺 +1。')])
        cx = Cx(Names(), build_rules(Names()), prefix='fx_t')
        cx.line_id = 'fx_t'
        node = quests.convert_node(nd, cx, [], False, collections.Counter(), None)
        opt = node['options'][0]
        self.assertEqual(opt['text'], '獎品放在工具間。')
        self.assertNotIn('說明', json.dumps(opt['success'], ensure_ascii=False))


if __name__ == '__main__':
    unittest.main()

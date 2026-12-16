# 不變式 3652（0jj）
"""0jj：結果小窗的敘述句尾有句號（設計書的句號在拆句時被吃掉，轉換器補回）；蜜腺「接受流動體驗」的結果句不寫時長（dev/work/0jj.md）。
要先跑過 tools/import/build_all.py（讀正式基本包）。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
sys.path.insert(0, IMPORT)

sys.path.insert(0, HERE)
from lib.q_lang import parse_outcome  # noqa: E402


class FlowExperienceText(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.pack = json.load(f)

    def test_nectar_flow_result_has_period_and_no_duration(self):
        q = next(x for x in self.pack['content']['quest'] if x['id'] == 'fc_nectar')
        node = next(n for n in q['nodes'] if n['id'] == '2')
        opt = next(o for o in node['options'] if o['label'] == '接受流動體驗')
        self.assertEqual(opt['success']['text'], '流動體驗結束，你的身體輕了一些，也比之前安靜。')
        self.assertNotIn('一週', opt['success']['text'])


class NarrativePeriod(unittest.TestCase):
    def test_narrative_gets_period(self):
        from test_imp44 import cx
        out, _, _ = parse_outcome('設 `nb_x_a`。敘述：你走樓梯', cx())
        self.assertEqual(out['text'], '你走樓梯。')
        out, _, _ = parse_outcome('設 `nb_x_a`。敘述：你走樓梯。', cx())
        self.assertEqual(out['text'], '你走樓梯。')
        out, _, _ = parse_outcome('設 `nb_x_a`。敘述：你說「好」', cx())
        self.assertEqual(out['text'], '你說「好」')
        # 句尾接著設計備註括號（之後被搬進 design_note）：句號在括號前面，不留成逗號
        out, _, _ = parse_outcome('設 `nb_x_a`。敘述：你走樓梯。（工單 0is 設計備註：說明）', cx())
        self.assertEqual(out['text'], '你走樓梯。（工單 0is 設計備註：說明）')


if __name__ == '__main__':
    unittest.main()

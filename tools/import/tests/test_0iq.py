"""0iq：任務點的「期限：`deadline { … }`」進轉換器（DATA 14.5；柚 ② 的倒數），以及這一單改的旗標寫法。

規格：docs/systems/DATA.md 14.5、14.7；docs/content/QUESTS.md 柚（cp_yuzu）②、阿返（oth_return）、阿蓮（fx_lian）、陸伯（fx_lu）；dev/work/0iq.md。
"""
import collections
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx  # noqa: E402
from lib.q_parse import RawNode  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)


def _node(body: str):
    """一個只有 kind story 與一行本文的任務點，轉出來的（node, probs, cx）。"""
    cx = Cx(NAMES, RULES, prefix='fx_t')
    cx.line_id = 'fx_t'
    nd = RawNode(line=1, num='2', title='測試', head='｜kind：`story`。', body=[(2, 3, body)])
    probs: list = []
    node = quests.convert_node(nd, cx, probs, False, collections.Counter(), None)
    return node, probs, cx


class Deadline(unittest.TestCase):
    def test_deadline_line_becomes_node_deadline(self):
        node, probs, cx = _node('期限：`deadline { kind: days, from: fx_t_go, days: 3, on_expire: { set_flags: [fx_t_late], close: true } }`')
        self.assertEqual(probs, [])
        self.assertEqual(node['deadline'], {'kind': 'days', 'from': 'fx_t_go', 'days': 3, 'on_expire': {'set_flags': ['fx_t_late'], 'close': True}})
        self.assertIn('fx_t_late', cx.flags_set)   # 到期立的旗標也算這條線寫的
        self.assertNotIn('text', node)              # 期限那一行不進正文

    def test_deadline_wait_and_trailing_note(self):
        node, probs, _ = _node('期限：`deadline { kind: days, from: fx_t_go, days: 2, on_expire: wait }`（說明）')
        self.assertEqual(probs, [])
        self.assertEqual(node['deadline'], {'kind': 'days', 'from': 'fx_t_go', 'days': 2, 'on_expire': 'wait'})

    def test_bad_shape_is_a_problem(self):
        node, probs, _ = _node('期限：六十天')
        self.assertNotIn('deadline', node)
        self.assertTrue(any(p['class'] == 'node-shape' and '期限' in p['reason'] for p in probs), probs)

    def test_unreadable_args_is_a_problem(self):
        node, probs, _ = _node('期限：`deadline { kind: days, from: [ }`')
        self.assertNotIn('deadline', node)
        self.assertTrue(probs, '讀不懂的參數要記問題')


class Formal(unittest.TestCase):
    """正式的設計書轉出來的線（quests.convert() 讀 docs/content/QUESTS.md）。"""

    @classmethod
    def setUpClass(cls):
        cls.r = quests.convert()
        cls.q = {e['id']: e for e in cls.r['entries']}

    def _n(self, qid, nid):
        return next(n for n in self.q[qid]['nodes'] if n['id'] == nid)

    def test_yuzu_countdown_is_node2_deadline(self):
        self.assertEqual(self._n('cp_yuzu', '2')['deadline'], {'kind': 'days', 'from': 'cp_yuzu_secret', 'days': 60, 'on_expire': {'set_flags': ['cp_yuzu_taken'], 'close': True}})
        for o in self._n('cp_yuzu', '1')['options']:
            self.assertNotIn('later', o.get('success') or {}, o['label'])

    def test_later_flags_read_with_flag_key(self):
        cases = (('oth_return', '1', '推開他的手', '1b', 'oth_return_again', 672, 'npc_fengfeng'),
                 ('fx_lian', '2', '借', '2b', 'fx_lian_repaid', 1344, 'npc_lian'),
                 ('fx_lu', '1', '借', '2', 'fx_lu_repaid', 1344, 'npc_lubo'))
        for qid, nid, label, reader, flag, hours, npc in cases:
            opt = next(o for o in self._n(qid, nid)['options'] if o['label'].split('，之後')[0] == label)   # v0.1.7 F9：選項寫金額
            self.assertEqual(opt['success']['later'], {'npc': npc, 'after_hours': hours, 'flags': {flag: True}}, qid)
            req = repr(self._n(qid, reader)['requires'])
            self.assertIn(f"'key': '{flag}'", req, qid)        # 核心條件 flag { key }，不帶 story:
            self.assertNotIn(f"'story:{flag}'", req, qid)


if __name__ == '__main__':
    unittest.main()

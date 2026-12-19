"""0lg：commission_link_effects.py（寫好的委託的連動逐一填效果）。"""
import copy
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import commission_link_effects as cle  # noqa: E402


def _comm():
    return [{
        'id': 'c1', 'stages': [{'faces': {'meat': {'gives': 'a'}}}, {'faces': {'meat': {'encounter': ['minion', 'minion']}}}],
        'links': {'a': {'type': 'skip', 'name': 'A'}, 'b': {'type': 'ease', 'name': 'B', 'effect': {'foes_minus': 1}}},
    }]


def _row(link='a', effect=None):
    return {'commission': 'c1', 'link': link, 'effect': effect or {'stage': 2, 'skip_explore': True}, 'doc': 'd', 'reason': 'r'}


class LinkEffects(unittest.TestCase):
    def _run(self, rows):
        with tempfile.TemporaryDirectory() as d:
            json.dump(_comm(), open(os.path.join(d, 'commission.json'), 'w'))
            t = os.path.join(d, 't.json')
            json.dump({'effects': rows}, open(t, 'w'))
            cle.run(d, t)
            return json.load(open(os.path.join(d, 'commission.json')))

    def test_applies(self):
        out = self._run([_row()])
        self.assertEqual(out[0]['links']['a']['effect'], {'stage': 2, 'skip_explore': True})
        self.assertEqual(out[0]['links']['b']['effect'], {'foes_minus': 1})

    def test_rejects(self):
        bad = [
            _row(effect={'stage': 2, 'bogus': True}),            # 不認得的鍵
            _row(effect={'stage': 1, 'skip_explore': True}),     # 沒在給它的階段之後
            _row(effect={'stage': 3, 'skip_explore': True}),     # 超過階段數
            _row(effect={'stage': 2}),                           # 只有 stage
            _row(link='zzz'),                                    # 連動不存在
            _row(link='b'),                                      # 已經有 effect
        ]
        for r in bad:
            with self.assertRaises(SystemExit, msg=json.dumps(r)):
                self._run([r])
        with self.assertRaises(SystemExit):
            self._run([_row(), _row()])                          # 寫兩次


if __name__ == '__main__':
    unittest.main()

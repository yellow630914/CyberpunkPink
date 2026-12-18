"""M7-skill-mech-a：夜課延伸三列、看對象的 needs、服裝的學習條件（dev/work/M7-skill-mech-a.md 第 7 節）。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import night_skills as ns  # noqa: E402


def _bare(c):
    c = {k: v for k, v in c.items() if k != 'text'}
    if isinstance(c.get('of'), list):
        c['of'] = [_bare(x) for x in c['of']]
    return c


class MechA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def test_outside_three_rows(self):
        o = self.by['nt_rel_leash_3']['outside']
        self.assertEqual((o['cap'], o['kind'], o['cells'], o['use']), (2, 'active', 2, {'ap': 2, 'per_fight': 1}))
        self.assertEqual(o['meat'], {'target': 'enemy', 'range': [1, 1], 'needs': {'overloaded': 'battle'}, 'do': [{'op': 'subdue', 'bonus': 4, 'waive': ['lose_turn']}]})
        o = self.by['nt_grit']['outside']
        self.assertEqual((o['cap'], o['kind'], o['cells'], o['use']), (3, 'reaction', 3.5, {'ap': 0, 'per_fight': 1}))
        self.assertEqual(o['net'], {'trigger': {'on': 'checked', 'who': 'self', 'if': 'persuade'}, 'react': {'dc': 6}})
        o = self.by['nt_vibe']['outside']
        self.assertEqual((o['cap'], o['kind'], o['cells'], o['use']), (2, 'reaction', 2, {'ap': 0, 'per_fight': 1}))
        self.assertEqual(o['net'], {'trigger': {'on': 'damaged', 'who': 'self', 'type': 'pleasure'}, 'react': {'damage': -8}})

    def test_gaps_left(self):
        gaps = {u['id'] for u in self.r['unresolved'] if u['class'] == 'engine-gap'}
        self.assertNotIn('nt_rel_leash_3', gaps)
        self.assertNotIn('nt_vibe', gaps)
        # 咬牙忍住的「蠱惑」一半（MA7）：0kq-XB 把那半句從延伸表刪掉了（使用者 2026-12-18），不再有缺口
        self.assertNotIn('nt_grit', gaps)

    def test_scene_needs(self):
        self.assertEqual(self.by['nt_rel_cutin_5']['scene']['needs'],
                         [{'kind': 'any', 'of': [{'kind': 'scene_vs_favorite', 'is': 'not_me'}, {'kind': 'scene_vs_contracted'}]}])
        self.assertEqual(self.by['nt_body_clasp_1']['scene']['needs'],
                         [{'kind': 'any', 'of': [{'kind': 'look', 'field': 'build', 'value': '豐滿'}, {'kind': 'scene_vs_look', 'field': 'build', 'value': '豐滿'}]}])
        self.assertEqual(self.by['nt_body_nuzzle_2']['scene']['needs'],
                         [{'kind': 'any', 'of': [{'kind': 'beast'}, {'kind': 'scene_vs_beast'}]}])

    def test_outfit_requires(self):
        req = [_bare(c) for c in self.by['nt_costume_transform_3']['requires']['conditions']]
        self.assertEqual(req, [{'kind': 'any', 'of': [{'kind': 'has_item', 'tag': 'magical_girl'}, {'kind': 'has_outfit', 'style': 'magical_girl'}]}])
        req = [_bare(c) for c in self.by['nt_costume_your_style_4']['requires']['conditions']]
        self.assertEqual(req, [{'kind': 'has_outfit', 'min': 2}])


if __name__ == '__main__':
    unittest.main()

"""0km-W5：構裝的效果碼欄（ITEMS 11.2～11.4、11.6、13 節 → items.py 的 construct_codes）。依據 dev/work/0km-plan.md 第 3 節與附錄 A。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import items  # noqa: E402


class FakeCtx:
    def __init__(self):
        self.problems = []

    def u(self, kind, cid, cls, line, raw, why, **kw):
        self.problems.append((cid, cls))


class FakeRow:
    line = 1

    def __init__(self, **cols):
        self.cols = cols
        self.by = {k: i for i, k in enumerate(cols)}

    def get(self, k):
        return self.cols.get(k, '')


def run(n, grade_i, grade, **cols):
    c = FakeCtx()
    e = {'id': 'x'}
    items.construct_codes(c, FakeRow(**cols), 'x', grade_i, n, grade, e, cols.pop('_w', None))
    return e, c.problems


class Codes(unittest.TestCase):
    def test_object_applies_to_each_grade_and_advanced_from_iii(self):
        cols = {'效果碼': '`{"jam_immune":true}`', '進階碼': '`{"jam_turns":2}`', '終極碼': '`{"jam_count":2}`'}
        e, p = run(4, 1, 2, **cols)
        self.assertEqual(e, {'id': 'x', 'jam_immune': True})
        e, p = run(4, 2, 3, **cols)
        self.assertEqual(e, {'id': 'x', 'jam_immune': True, 'advanced': {'jam_turns': 2}})
        e, p = run(4, 3, 4, **cols)
        self.assertEqual(e['ultimate'], {'jam_count': 2})
        self.assertEqual(p, [])

    def test_array_is_one_per_grade_and_null_is_none(self):
        cols = {'效果碼': '`[null,{"mods":{"trace_round":1}},{"mods":{"trace_round":1}}]`'}
        self.assertEqual(run(3, 0, 2, **cols)[0], {'id': 'x'})
        self.assertEqual(run(3, 2, 4, **cols)[0], {'id': 'x', 'mods': {'trace_round': 1}})

    def test_bad_cells_are_reported_not_guessed(self):
        e, p = run(2, 0, 1, **{'效果碼': '`{"zap":1}`'})
        self.assertEqual((e, p), ({'id': 'x'}, [('x', 'field-mismatch')]))
        e, p = run(2, 0, 1, **{'效果碼': '`{bad`'})
        self.assertEqual(p, [('x', 'field-mismatch')])
        e, p = run(2, 0, 1, **{'效果碼': '`[{},{},{}]`'})
        self.assertEqual(p, [('x', 'field-mismatch')])
        e, p = run(1, 0, 1, **{'進階碼': '`{"min_gear":"deep"}`'})   # min_gear 只有基本的一塊
        self.assertEqual(p, [])   # I 級不看進階碼
        e, p = run(2, 1, 3, **{'進階碼': '`{"min_gear":"deep"}`'})
        self.assertEqual((e, p), ({'id': 'x'}, [('x', 'field-mismatch')]))

    def test_dash_and_blank_are_none(self):
        self.assertEqual(run(1, 0, 1, **{'效果碼': '—', '進階碼': ''})[0], {'id': 'x'})

    def test_basic_only_keys(self):
        e, _ = run(1, 0, 1, **{'效果碼': '`{"target":"foe","min_gear":"deep"}`'})
        self.assertEqual(e, {'id': 'x', 'target': 'foe', 'min_gear': 'deep'})


class PackShape(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            cls.cs = {e['id']: e for e in json.load(f)['content']['construct']}

    def test_counts(self):
        self.assertEqual(len(self.cs), 139)
        with_keys = [e for e in self.cs.values() if any(k in e for k in ('do', 'mods', 'on_attack', 'on_turn_start', 'on_overload', 'on_activate', 'unit_tags', 'start_status', 'area', 'advanced', 'ultimate', 'jam_immune', 'gear_mods', 'min_gear'))]
        self.assertGreaterEqual(len(with_keys), 80)

    def test_advanced_is_delta_not_total(self):
        e = self.cs['cs_heat_shroud_3']
        self.assertEqual(e['on_turn_start'][0]['amount'], 1)
        self.assertEqual(e['advanced']['on_turn_start'][0]['amount'], 1)

    def test_maze_copies_get_the_keys(self):
        self.assertEqual(self.cs['cs_maze_starter_pistol'].get('jam_immune'), True)
        self.assertEqual(self.cs['cs_maze_light_blade'].get('do'), self.cs['cs_light_blade_1'].get('do'))

    def test_no_unresolved(self):
        out = os.path.join(IMPORT, 'out', 'construct.unresolved.json')
        if os.path.exists(out):
            with open(out, encoding='utf-8') as f:
                d = json.load(f)
            self.assertEqual(d['unresolved'], [])

    def test_chaste_action_tags(self):
        with open(os.path.join(ROOT, 'engine', 'data', 'rules', 'abilities.json'), encoding='utf-8') as f:
            ab = {a['id']: a for a in json.load(f)}
        for i in ('sk_socialite_in_character', 'sk_socialite_look_here', 'sk_socialite_stay', 'sk_socialite_swoon', 'sk_socialite_dizzy'):
            self.assertEqual(ab[i]['net']['action_tags'], ['tease'], i)
        for i in ('sk_socialite_poke', 'sk_socialite_city_fall'):
            self.assertEqual(ab[i]['net']['action_tags'], ['pleasure'], i)


if __name__ == '__main__':
    unittest.main()

import json
import unittest

from lib import builtin, refs, schema
from tests.helpers import ENGINE_ENEMIES

GOOD = {'id': 'en_t', 'name': 't', 'desc': 'd', 'faction': 'none', 'rank': 'minion', 'grades': [1, 2], 'kind': 'human', 'mode': 'lethal',
        'position': {'prefer': [1]}, 'weapons': [{'class': 'pistol'}], 'ai': {'focus': 1.0, 'flee_below': 0.3}}


class SchemaTest(unittest.TestCase):
    def setUp(self):
        self.t = schema.load_schema('enemy')

    def test_good_entry_passes(self):
        self.assertEqual(schema.check_entry(self.t, GOOD), [])

    def test_catches_each_kind_of_problem(self):
        cases = {
            'grades': ([1, 9], 'grades[1]'), 'rank': ('king', 'rank'), 'mode': ('不攻擊', 'mode'),
            'weapons': ([{'name': 'x'}], 'weapons[0].class'),
        }
        for field, (val, path) in cases.items():
            e = {**GOOD, field: val}
            self.assertIn(path, [p['path'] for p in schema.check_entry(self.t, e)], field)
        e = dict(GOOD)
        del e['position']
        self.assertIn('position', [p['path'] for p in schema.check_entry(self.t, e)])   # requiredWhen base absent
        e = {**GOOD, 'base': 'en_x'}
        del e['position']
        self.assertEqual(schema.check_entry(self.t, e), [])                             # 有 base 就不必寫
        e = {**GOOD, 'fragment': {}}
        self.assertTrue(schema.check_entry(self.t, e))                                  # onlyWhen kind program

    def test_null_is_present_not_missing(self):
        """JSON 的 null 算「有寫」（和 check.ts 的 === undefined 一致）：engine 的 en_ev_concierge 靠這一點。"""
        with open(ENGINE_ENEMIES, encoding='utf-8') as f:
            ev = next(e for e in json.load(f) if e['id'] == 'en_ev_concierge')
        self.assertIsNone(ev['fragment']['source'])
        self.assertEqual(schema.check_entry(self.t, ev), [])

    def test_all_engine_enemies_pass_and_no_unsupported_keyword(self):
        with open(ENGINE_ENEMIES, encoding='utf-8') as f:
            rows = json.load(f)
        bad = {e['id']: schema.check_entry(self.t, e) for e in rows if schema.check_entry(self.t, e)}
        self.assertEqual(bad, {})
        self.assertEqual(schema.UNSUPPORTED, set(), '欄位表用到了 check.py 還不支援的關鍵字：' + ', '.join(sorted(schema.UNSUPPORTED)))

    def test_every_schema_file_loads_without_unsupported_keyword(self):
        import glob
        import os
        schema.UNSUPPORTED.clear()
        for p in glob.glob(os.path.join(schema.SCHEMA_DIR, '*.json')):
            kind = os.path.basename(p)[:-5]
            schema.check_entry(schema.load_schema(kind), {'id': 'x'})
        # 只檢查根；深一點的在各種類的轉換器接上時再驗
        self.assertEqual(schema.UNSUPPORTED, set())


class RefsTest(unittest.TestCase):
    def test_schema_refs_found(self):
        paths = dict(refs.schema_refs(schema.load_schema('enemy')))
        self.assertEqual(paths['weapons[].class'], ['weapon_class'])
        self.assertEqual(paths['attached[].enemy'], ['enemy'])

    def test_unknown_reference_reported(self):
        e = {**GOOD, 'faction': 'nope', 'weapons': [{'class': 'zzz'}], 'attached': [{'enemy': 'en_t'}, {'enemy': 'en_missing'}]}
        bad = refs.check_refs('enemy', [e], {'enemy': {'en_t'}, 'faction': {'hizakura'}}, [('faction', ['faction'], {'none'})])
        got = sorted((b['path'], b['value']) for b in bad)
        self.assertEqual(got, [('attached[1].enemy', 'en_missing'), ('faction', 'nope'), ('weapons[0].class', 'zzz')])
        ok = refs.check_refs('enemy', [GOOD], {'enemy': {'en_t'}}, [('faction', ['faction'], {'none'})])
        self.assertEqual(ok, [])

    def test_builtin_ids_read_from_engine_index(self):
        self.assertIn('melee', builtin.ids_of('weapon_class'))
        self.assertIn('en_hz_patrol', builtin.ids_of('enemy'))
        self.assertIn('hizakura', builtin.ids_of('faction'))


if __name__ == '__main__':
    unittest.main()

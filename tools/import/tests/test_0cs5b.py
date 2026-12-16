"""0cs-5B：SITES 13.4 場地表 → arena_field 轉換器。
不變式 3659（0cs-5B）：場地表轉出的每一筆都過欄位表、有出處；格式不對的整筆放著（hold）；設計書現在的表是空的（內容是 5C）。"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import arena_fields  # noqa: E402
import build_all  # noqa: E402
from lib import md  # noqa: E402

HEAD = '''# SITES

### 13.4 樂園島的場館區

| `id` | 名稱 `name` | 簡介 `text` | 戰場 `mode` | `cover` | `field` | `nodes` | `soft` | `facilities` | `grades` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|
'''
ROWS = [
    '| `field_t_open` | 空場 | 什麼都沒有的場子。 | `meat` | — | — | — | — | — | — | — | — |',
    '| `field_t_pillars` | 柱林 | 網內立著一排發光的柱子。 | `net` | `{"ally":[0,1,0,1],"foe":[1,0,2,0]}` | `{"dark":true}` | `[{"kind":"relay","name":"中繼站"}]` | `[{"side":"foe","slot":2,"kind":"crowd","rounds":3}]` | `arena_t`、`arena_u` | 1、2、3 | 2 | `tg_net` |',
    '| `field_t_dense` | 密 | 擠。 | `net` | `dense` | — | — | — | — | — | 0.5 | — |',
]


def run(rows, kinds=None):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, 'docs', 'world')
        os.makedirs(p)
        with open(os.path.join(p, 'SITES.md'), 'w', encoding='utf-8') as f:
            f.write(HEAD + '\n'.join(rows) + '\n')
        out = os.path.join(d, 'out')
        os.makedirs(out)
        if kinds is not None:
            with open(os.path.join(out, 'facility_type.json'), 'w', encoding='utf-8') as f:
                json.dump([{'id': k} for k in kinds], f)
        return arena_fields.convert(d, out)


class ArenaFieldsTest(unittest.TestCase):
    def test_fields_are_copied_as_written(self):
        r = run(ROWS)
        self.assertEqual(r['unresolved'], [])
        by = {e['id']: e for e in r['entries']}
        self.assertEqual(sorted(by), ['field_t_dense', 'field_t_open', 'field_t_pillars'])
        self.assertEqual(by['field_t_open'], {'id': 'field_t_open', 'name': '空場', 'text': '什麼都沒有的場子。', 'mode': 'meat'})  # 沒寫不補預設
        p = by['field_t_pillars']
        self.assertEqual(p['cover'], {'ally': [0, 1, 0, 1], 'foe': [1, 0, 2, 0]})
        self.assertEqual(p['field'], {'dark': True})
        self.assertEqual(p['nodes'], [{'kind': 'relay', 'name': '中繼站'}])
        self.assertEqual(p['soft'], [{'side': 'foe', 'slot': 2, 'kind': 'crowd', 'rounds': 3}])
        self.assertEqual(p['facilities'], ['arena_t', 'arena_u'])
        self.assertEqual(p['grades'], [1, 2, 3])
        self.assertEqual(p['weight'], 2)
        self.assertEqual(p['tags'], ['tg_net'])
        self.assertEqual(by['field_t_dense']['cover'], 'dense')
        self.assertEqual(by['field_t_dense']['weight'], 0.5)

    def test_every_entry_has_source_and_passes_schema(self):
        r = run(ROWS)
        ok, rejected, checked = arena_fields.validate_schema(r)
        self.assertTrue(checked)
        self.assertEqual(rejected, {})
        self.assertEqual(len(ok), 3)
        for e in r['entries']:
            s = r['src'][e['id']]
            self.assertEqual(s['doc'], 'docs/world/SITES.md')
            self.assertGreater(s['line'], 0)

    def test_bad_rows_are_held(self):
        r = run([
            '| `af_wrong` | 錯 | 字首不對 | `meat` | — | — | — | — | — | — | — | — |',
            '| `field_t_mode` | 錯 | mode 不對 | `space` | — | — | — | — | — | — | — | — |',
            '| `field_t_json` | 錯 | JSON 壞 | `net` | — | — | `[{"kind":` | — | — | — | — | — |',
            '| `field_t_weight` | 錯 | 權重 | `net` | — | — | — | — | — | — | 很大 | — |',
            ROWS[0],
            ROWS[0],
        ])
        self.assertEqual([e['id'] for e in r['entries']], ['field_t_open'])
        ids = [u['id'] for u in r['unresolved']]
        self.assertEqual(ids, ['af_wrong', 'field_t_mode', 'field_t_json', 'field_t_weight', 'field_t_open'])
        self.assertTrue(all(u['hold'] for u in r['unresolved']))

    def test_schema_rejects_wrong_cover_length(self):
        r = run(['| `field_t_cover` | 蓋 | 三格不行 | `net` | `{"ally":[0,1,0],"foe":[1,0,2,0]}` | — | — | — | — | — | — | — |'])
        ok, rejected, _ = arena_fields.validate_schema(r)
        self.assertEqual(ok, [])
        self.assertEqual(list(rejected), ['field_t_cover'])

    def test_unknown_facility_is_reported_not_held(self):
        r = run(ROWS, kinds=['arena_t'])
        self.assertEqual(len(r['entries']), 3)
        self.assertEqual([(u['id'], u['hold']) for u in r['unresolved']], [('field_t_pillars', False)])
        self.assertIn('arena_u', r['unresolved'][0]['reason'])

    def test_design_doc_table_converts_clean(self):
        r = arena_fields.convert()
        self.assertEqual(r['unresolved'], [])
        ok, rejected, _ = arena_fields.validate_schema(r)
        self.assertEqual(rejected, {})
        self.assertEqual(len(ok), len(r['entries']))

    def test_build_all_runs_it_after_facility_rooms(self):
        names = [s for s, _ in build_all.STEPS]
        self.assertIn('arena_fields.py', names)
        self.assertGreater(names.index('arena_fields.py'), names.index('facility_rooms.py'))
        self.assertIn('arena_field', build_all.schema_kinds())


if __name__ == '__main__':
    unittest.main()

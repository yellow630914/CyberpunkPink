"""IMP-13：decisive／opinion 行、渡口的標記屬性與地圖種類、招牌行動與顏色。"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from tests.helpers import ROOT  # noqa: E402
import commission_templates  # noqa: E402
import enemies  # noqa: E402,F401
import maps  # noqa: E402
from lib import md, schema  # noqa: E402


class DecisiveOpinion(unittest.TestCase):
    @classmethod
    def setUp(cls):
        doc = md.load(os.path.join(ROOT, commission_templates.DOC))
        cls.hs = md.headings(doc)
        cls.r = commission_templates.convert_types_links(doc, cls.hs)
        cls.by = {t['id']: t for t in cls.r['types']}

    def test_all_19_types_have_decisive_or_opinion_and_pass_schema(self):
        self.assertEqual(len(self.by), 19)
        table = schema.load_schema('commission_type')
        for i, t in self.by.items():
            ent = {k: v for k, v in t.items() if not k.startswith('_')}
            self.assertTrue('decisive' in ent or 'opinion' in ent, i)
            self.assertEqual(t['_state'], {}, i)
            self.assertEqual(schema.check_entry(table, ent), [], i)

    def test_values_verbatim(self):
        self.assertEqual(self.by['ct_type_seize']['decisive'], {'kind': 'take', 'at': 'T'})
        self.assertEqual(self.by['ct_type_collect']['decisive'], {'kind': 'check', 'at': 'T', 'basic': 'intimidate'})
        self.assertEqual(self.by['ct_type_smear']['opinion']['topic_kind'], 'smear')
        self.assertNotIn('decisive', self.by['ct_type_smear'])

    def test_net_field_line(self):
        # DOC-net-field：內海型的 `net` 一行，JSON 照原樣、過欄位表
        got = {i: t['net'] for i, t in self.by.items() if 'net' in t}
        self.assertEqual(len(got), 5)
        steal = [v for v in got.values() if v.get('airgap') == 0.3]
        self.assertEqual(steal, [{'facility': 'office', 'objectives': ['defeat', 'download'], 'airgap': 0.3}])
        self.assertTrue(all(set(v) <= {'facility', 'objectives', 'airgap', 'lace'} for v in got.values()))

    def test_scene_with_target_is_flagged(self):
        flagged = {u['id'] for u in self.r['unresolved'] if u['text'] == 'decisive.with'}
        self.assertEqual(flagged, {'ct_type_honeypot', 'ct_type_entertain'})
        self.assertEqual(self.by['ct_type_honeypot']['decisive']['with'], 'target')

    def test_field_json_errors(self):
        class B:  # 假條列
            text = '**決定性的欄位**（`decisive`）：`{壞的}`'
            line = 1
        v, err = commission_templates._field_json(B, '決定性的欄位', 'decisive')
        self.assertIsNone(v)
        self.assertIn('JSON', err)
        self.assertEqual(commission_templates._field_json(None, 'x', 'decisive'), (None, None))


class FerryMap(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = maps.convert()
        cls.v = maps.validate(cls.r)
        cls.e = next(e for e in cls.v['entries'] if e['id'] == 'map_wall_ferry')

    def test_kind_is_subnet_from_doc(self):
        self.assertEqual(self.e['kind'], 'subnet')
        # 群落的網內地圖（COMMISSION_MAPS 34～38，0ct）也是 subnet；其他模板的 kind 仍是 id 去掉 map_
        colony = sorted(e['id'] for e in self.v['entries'] if e['id'].startswith('map_colony_'))
        self.assertEqual(colony, ['map_colony_abyss', 'map_colony_body', 'map_colony_look', 'map_colony_relation', 'map_colony_sense'])
        for e in self.v['entries']:
            # 0ij-B：企業環礁的員工區（COMMISSION_MAPS 第 39 節）也是 subnet
            if e['id'] in ('map_wall_ferry', 'map_atoll_staff') or e['id'].startswith('map_colony_'):
                self.assertEqual(e['kind'], 'subnet', e['id'])
            else:
                self.assertEqual(e['kind'], e['id'][4:], e['id'])

    def test_no_fits_or_weight_and_no_noise(self):
        self.assertNotIn('fits', self.e)
        self.assertNotIn('district_weight', self.e)
        self.assertEqual([u for u in self.r['unresolved'] if u['id'] == 'map_wall_ferry'], [])

    def test_marker_attributes(self):
        cells = {c['id']: c for c in self.e['sheets'][0]['cells']}
        for i in ('$1', '$2', '$3'):
            self.assertIs(cells[i]['rogue_spot'], True)
        self.assertIs(cells['$4']['colony_rest'], True)
        self.assertIs(cells['$5']['colony_stall'], True)
        self.assertNotIn('rogue_spot', cells['E1'])


class NetEnemies(unittest.TestCase):
    def test_signature_and_color_read(self):
        path = os.path.join(ROOT, 'tools', 'import', 'out', 'enemy.json')
        if not os.path.exists(path):
            self.skipTest('先跑 enemies.py')
        d = json.load(open(path, encoding='utf-8'))
        es = {e['id']: e for e in (d if isinstance(d, list) else d['entries'])}
        self.assertEqual(es['en_drone_spider']['signature'][0]['name'], '自動監視')
        self.assertGreaterEqual(sum(1 for e in es.values() if e.get('signature')), 180)
        self.assertEqual(es['en_lace_white_lamp']['color'], 'white')
        self.assertEqual(es['en_lace_black_veil']['color'], 'black')
        for i, e in es.items():
            if e.get('kind') == 'lace' and i in es and not i.startswith('en_nc_lace_flux'):
                self.assertIn(e.get('color'), ('white', 'pink', 'black'), i)


if __name__ == '__main__':
    unittest.main()

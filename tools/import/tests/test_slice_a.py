"""切片 A 轉換器（IMP-3-slice-a）：每個轉換器的單元測試。數字是目前設計書的現況（文件改了要一起改）。"""
import json
import os
import tempfile
import unittest

import commission_templates
import facility
import factions
import maps
import pr_opponent
import transit
from lib import coverage, pack, refs, schema
from tests.helpers import ROOT


class FactionsTest(unittest.TestCase):
    def test_roster(self):
        r = factions.convert()
        ids = [e['id'] for e in r['entries']]
        self.assertEqual(len(ids), 29)
        self.assertEqual(len(set(ids)), 29)
        self.assertEqual({e['class'] for e in r['entries']}, {'corp', 'street', 'public'})
        v = factions.validate(r)
        self.assertEqual(v['rejected'], {})
        e = next(x for x in r['entries'] if x['id'] == 'hizakura')
        self.assertEqual((e['name'], e['short'], e['class']), ('緋櫻重工', '緋櫻', 'corp'))
        self.assertTrue(all(s['doc'] == 'docs/world/FACTIONS.md' and s['section'] and s['line'] for s in r['src'].values()))

    def test_no_abbreviation_is_reported_not_guessed(self):
        r = factions.convert()
        amb = [u for u in r['unresolved'] if u['class'] == 'ambiguous']
        self.assertTrue(amb)
        for u in amb:
            e = next(x for x in r['entries'] if x['id'] == u['id'])
            self.assertEqual(e['short'], e['name'])


class FacilityTest(unittest.TestCase):
    def test_sites_16(self):
        r = facility.convert()
        self.assertEqual(len(r['entries']), 43)
        self.assertEqual(facility.validate(r)['rejected'], {})
        c = next(x for x in r['entries'] if x['id'] == 'convenience_store')
        self.assertEqual(c['functions'], ['buy', 'work'])
        self.assertTrue(any(u['class'] == 'dict-miss' for u in r['unresolved']))

    def test_split_top_keeps_parentheses(self):
        self.assertEqual(facility.split_top('買（藥、食）、賣', '、'), ['買（藥、食）', '賣'])
        codes, miss = facility.functions_of('買、娛樂、打工', {'買': 'buy', '打工': 'work'})
        self.assertEqual((codes, miss), (['buy', 'work'], ['娛樂']))


class MapsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = maps.convert()
        cls.v = maps.validate(cls.r)

    def test_counts(self):
        self.assertEqual(len(self.r['doc_ids']) if isinstance(self.r['doc_ids'], (list, dict)) else 0, 30)
        self.assertEqual(len(self.v['entries']), 19)
        self.assertEqual(sum(len(e['sheets']) for e in self.v['entries']), 41)

    def test_single_sheet_templates_held_not_invented(self):
        held = set(maps.doc_ids()) - {e['id'] for e in self.v['entries']}
        self.assertEqual(len(held), 11)
        self.assertIn('map_clinic', held)

    def test_layout_rows_square(self):
        for e in self.v['entries']:
            for s in e['sheets']:
                w, h = s['size']
                self.assertEqual(len(s['layout']), h)
                self.assertTrue(all(len(row) == w for row in s['layout']))

    def test_matches_doc_json_samples(self):
        """設計書裡有完整 JSON 樣本的樣板，轉出來的和樣本逐欄相同（name、need 是文件散文，不比）。"""
        samples = maps.samples()
        done = 0
        for mid in ('map_office_small', 'map_club'):
            got = next(e for e in self.v['entries'] if e['id'] == mid)
            want = samples[mid]
            norm = lambda x: json.loads(json.dumps(x))  # noqa: E731
            for k, val in want.items():
                if k in ('name', 'need', '_src'):
                    continue
                if k == 'sheets':  # cells 的順序：樣本照格子排，表照出現順序；順序不是欄位的意思，照 id 排再比
                    for gs, ws in zip(got['sheets'], val):
                        for kk, vv in ws.items():
                            a, b = gs.get(kk), vv
                            if kk == 'cells':
                                a, b = sorted(a, key=lambda c: c['id']), sorted(b, key=lambda c: c['id'])
                            self.assertEqual(norm(a), norm(b), f'{mid}.sheets.{kk}')
                    continue
                self.assertEqual(got.get(k), val, f'{mid}.{k}')
            done += 1
        self.assertEqual(done, 2)

    def test_every_entry_has_source(self):
        for e in self.v['entries']:
            s = self.v['src'][e['id']]
            self.assertTrue(s['doc'].startswith('docs/') and s['section'] and s['line'])

    def test_schema_ok(self):
        table = schema.load_schema('special_map')
        for e in self.v['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])


class CommissionTemplatesTest(unittest.TestCase):
    def test_decode_objects(self):
        objs, bad = commission_templates.decode_objects('{"a": 1}\n{"b": [2]}')
        self.assertEqual(objs, [{'a': 1}, {'b': [2]}])
        self.assertEqual(bad, [])

    def test_doc_ids(self):
        self.assertEqual(len(commission_templates.doc_ids_of('stream_goal')), 46)
        self.assertEqual(len(commission_templates.doc_ids_of('commission_modifier')), 50)
        self.assertEqual(len(commission_templates.doc_ids_of('commission_type')), 19)
        self.assertEqual(len(commission_templates.doc_ids_of('commission_link')), 95)

    def test_modifier_text_is_verbatim_and_effect_empty(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, commission_templates.DOC))
        r = commission_templates.convert_modifiers(doc, md.headings(doc))
        v = commission_templates.validate_simple('commission_modifier', r)
        self.assertEqual(len(v['entries']), 50)
        e = next(x for x in v['entries'] if x['id'] == 'party_tonight')
        self.assertEqual(e['effect'], {})
        self.assertIn('混進賓客', e['text'])

    def test_goals_with_unknown_events_are_not_written(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, commission_templates.DOC))
        r = commission_templates.convert_goals(doc, md.headings(doc))
        v = commission_templates.validate_simple('stream_goal', r)
        self.assertEqual(len(v['entries']) + len(v['rejected']), 40)
        self.assertEqual(len(v['entries']), 2)


class PrOpponentTest(unittest.TestCase):
    def test_partial_only(self):
        r = pr_opponent.convert()
        self.assertEqual(len(r['entries']), 30)
        e = next(x for x in r['entries'] if x['id'] == 'pr_hizakura')
        self.assertEqual(e['faction'], 'hizakura')
        self.assertIn(e.get('start'), ('opposite', 'center', None))
        for x in r['entries']:
            self.assertTrue(set(x['cell_order']) <= set(pr_opponent.CELLS.values()))
        miss = [u for u in r['unresolved'] if u['class'] == 'missing-required']
        self.assertEqual(len(miss), 90)

    def test_doc_ids(self):
        self.assertEqual(len(pr_opponent.doc_ids()), 30)


class TransitTest(unittest.TestCase):
    def test_lines(self):
        r = transit.convert()
        self.assertEqual([x['name'] for x in r['lines']], ['地鐵紅線', '地鐵櫻線', '輕軌環線', '外環巴士', '渡輪'])
        red = r['lines'][0]
        self.assertEqual((red['kind'], red['minutes_per_stop']), ('metro', 5))
        self.assertEqual(red['stops_text'][0], '冠冕中央')
        self.assertEqual(len(r['skipped']), 2)


class CoverageSliceATest(unittest.TestCase):
    def test_every_doc_only_has_a_reason(self):
        for k in ('special_map', 'faction', 'facility_type', 'stream_goal', 'commission_modifier', 'commission_type', 'commission_link', 'pr_opponent', 'transit_line'):
            self.assertIn(k, coverage.DOC_SOURCES)
            self.assertEqual(len(coverage.doc_ids(k)) > 0, True, k)


class BuildPackTest(unittest.TestCase):
    def test_pack_manifest_and_refs(self):
        out = os.path.join(ROOT, 'tools', 'import', 'out')
        p = pack.read_pack(os.path.join(out, 'slice-a.pack.json')) if os.path.exists(os.path.join(out, 'slice-a.pack.json')) else None
        if p is None:
            self.skipTest('還沒跑 build_slice_a.py')
        self.assertEqual(pack.manifest_problems(p), [])
        self.assertEqual(p['role'], 'base')


if __name__ == '__main__':
    unittest.main()

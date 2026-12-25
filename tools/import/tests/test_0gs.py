"""0gs：正式包的設施種類把規則包同 id 的功能欄帶回來（tools/import/facility_carry.py；dev/work/0gs-facility-fields.md）。

不依賴 out/：用 facility.convert()（SITES 16）加 facility_carry.carry()（規則包 engine/data/rules/facility_types.json）。
"""
import copy
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import facility  # noqa: E402
import facility_carry  # noqa: E402
from lib import schema  # noqa: E402
from tests.helpers import ROOT  # noqa: E402

EXPECT = {
    'aid_clinic': ['detox'], 'apparel_shop': ['craft', 'dye'], 'construct_store': ['construct_shop'], 'cyber_shop': ['craft'],   # construct_store：0gw 補了 SITES 16.1 的列，construct_shop 由規則包帶回
    'fan_stall': ['bodywork', 'craft', 'unreg_desk'],
    'gun_shop': ['craft'], 'hotel': ['sleep'], 'mission': ['therapy'], 'pod_shop': ['sleep'], 'sanatorium': ['bodywork', 'therapy'],
    'studio': ['edit'], 'theater': ['stage'], 'basement': ['stage'], 'livehouse': ['stage'], 'tuning_clinic': ['tuning'],
}


def _rules():
    with open(facility_carry.RULES, encoding='utf-8') as f:
        return json.load(f)


def _carried():
    return facility_carry.carry(facility.convert()['entries'], _rules(), facility_carry._lines(facility_carry.RULES))


class Carry(unittest.TestCase):
    def test_formal_entries_contain_every_rules_function_field(self):
        entries, _, _ = _carried()
        by = {e['id']: e for e in entries}
        for r in _rules():
            if r['id'] not in by:
                continue
            for k, v in r.items():
                if k in facility_carry.OWNED:
                    continue
                self.assertIn(k, by[r['id']], f'{r["id"]}.{k} 沒帶過來')
                self.assertEqual(by[r['id']][k], v, f'{r["id"]}.{k} 值和規則包不同')

    def test_exactly_the_reported_fields_are_carried(self):
        _, added, _ = _carried()
        self.assertEqual({k: sorted(v) for k, v in added.items()}, EXPECT)

    def test_existing_fields_are_never_overwritten(self):
        base = facility.convert()['entries']
        entries, _, _ = facility_carry.carry(base, _rules())
        for a, b in zip(base, entries):
            for k, v in a.items():
                self.assertEqual(b[k], v, f'{a["id"]}.{k} 被改了')

    def test_idempotent(self):
        once, _, _ = _carried()
        twice, added2, _ = facility_carry.carry(copy.deepcopy(once), _rules())
        self.assertEqual(once, twice)
        self.assertEqual(added2, {})

    def test_all_pass_schema(self):
        entries, _, unresolved = _carried()
        table = schema.load_schema('facility_type')
        for e in entries:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])
        self.assertFalse([u for u in unresolved if u.get('hold')])

    def test_layout_fields_not_carried(self):
        _, added, _ = _carried()
        for fields in added.values():
            self.assertFalse(set(fields) & {'hours', 'map', 'staff', 'reef_chart', 'dive'})

    def test_source_recorded_per_field(self):
        _, added, _ = _carried()
        for fid, fields in added.items():
            for k, s in fields.items():
                self.assertEqual(s['doc'], 'engine/data/rules/facility_types.json')
                self.assertIn(f'{fid}.{k}', s['section'])
                self.assertGreater(s['line'], 0)

    def test_clinic_keeps_0gb_fields(self):
        by = {e['id']: e for e in _carried()[0]}
        self.assertEqual(by['clinic']['clinic'], {'grade': 'clinic'})
        self.assertEqual(by['clinic']['sleep']['cost'], 50)


if __name__ == '__main__':
    unittest.main()

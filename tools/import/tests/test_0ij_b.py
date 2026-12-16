# 不變式（待編號；dev/work/0ij-b.md 第三節）。
"""0ij-B：環礁員工區的固定子網、白石門的店、療養院的診間、二手車行（SITES 13.6、13.9、13.10、16.1；LAYOUTS 27.1、28.1；COMMISSION_MAPS 39）。"""
from __future__ import annotations

import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import world_common  # noqa: E402

ROOT = world_common.ROOT
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
CORPS = ['hizakura', 'starbelle', 'nectar', 'kaleido', 'nightingale', 'eden', 'kunlun', 'blackspring', 'netvigil']


class Ij(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.c = json.load(f)['content']

    def by(self, kind, i):
        return next((e for e in self.c[kind] if e['id'] == i), None)

    def test_net_map_per_corp(self):
        maps = {m['id']: m for m in self.c['net_map']}
        self.assertEqual(sorted(maps), sorted(f'nm_atoll_{x}' for x in CORPS))
        for x in CORPS:
            m = maps[f'nm_atoll_{x}']
            self.assertEqual((m['region'], m['faction'], m['map']), ('subnet', x, 'map_atoll_staff'))

    def test_net_map_requires_corp_favor(self):
        # 0iv（使用者 2026-12-16）：進員工區看那家企業的好感 20 以上，沒有員工證
        for x in CORPS:
            m = self.by('net_map', f'nm_atoll_{x}')
            self.assertEqual(m['requires'], [{'kind': 'favor', 'key': x, 'min': 20}])
            self.assertNotIn('員工證', self.by('net_site', f'ns_atoll_{x}_staff')['desc'])
            self.assertNotIn('when', self.by('net_site', f'ns_atoll_{x}_staff'))

    def test_net_site_points_to_map(self):
        for x in CORPS:
            s = self.by('net_site', f'ns_atoll_{x}_staff')
            self.assertIsNotNone(s, x)
            self.assertEqual(s['setup'], {'fixed': f'nm_atoll_{x}'})
            self.assertEqual(s['kind'], 'netrun')

    def test_staff_map_two_sheets(self):
        m = self.by('special_map', 'map_atoll_staff')
        self.assertEqual(m['kind'], 'subnet')
        self.assertEqual([s['id'] for s in m['sheets']], ['staff', 'management'])
        for s in m['sheets']:
            self.assertEqual(set(s['legend']), set('#.EgacfpwomirbvX'.replace('X', 'x')))

    def test_blackspring_gate_shop(self):
        s = self.by('shop', 's_atoll_blackspring_f3')
        self.assertEqual((s['block'], s['facility']), ('b_atoll_blackspring', 'F3'))
        self.assertEqual(len(s['fixed_constructs']), 6)
        self.assertNotIn('fixed_skins', s)
        cons = {x['id']: x for x in self.c['construct']}
        for i in s['fixed_constructs']:
            self.assertEqual(cons[i]['brand'], 'blackspring')
            self.assertIn(cons[i]['class'], ('weapon', 'defense'))
            self.assertNotEqual(cons[i].get('legal'), 'banned')

    def test_sanatorium_and_used_car_lot_placed(self):
        v = self.by('block', 'b_glass_shore_villas')['facilities']
        self.assertEqual(v['F8']['type'], 'sanatorium')
        self.assertEqual(v['F3']['type'], 'landmark')
        e = self.by('block', 'b_rustbelt_east_gate')['facilities']
        self.assertEqual(e['F9']['type'], 'used_car_lot')
        self.assertEqual(e['F3']['type'], 'gas_garage')


if __name__ == '__main__':
    unittest.main()

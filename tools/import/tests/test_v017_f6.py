"""v0.1.7 F6：任務文件的群落地點、「不走場景」的檢定、樓梯卡死的檢查（dev/work/fix-v017-waves.md F6）。不變式（待編號）。"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

import maps  # noqa: E402
from world_common import ROOT  # noqa: E402

PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')


class F6(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.c = json.load(f)['content']

    def test_colony_places(self):
        """`net` 門町 → { where: net, net: ns_colony_relation }；五處群落都有任務點用到，也都查得到。"""
        used = {n['at']['net'] for q in self.c['quest'] if q['id'].startswith('rg_') for n in q['nodes'] if (n.get('at') or {}).get('where') == 'net'}
        self.assertEqual(used, {'ns_colony_relation', 'ns_colony_sense', 'ns_colony_body', 'ns_colony_look', 'ns_colony_abyss'})
        self.assertLessEqual(used, {s['id'] for s in self.c['net_site']})

    def test_scene_alt(self):
        by = {c['id']: c for c in self.c['commission']}
        alt = {i: by[i]['stages'][-1]['faces']['meat']['goal']['alt'] for i in ('rg_ako_c_standin', 'rg_lounge_c_guest')}
        self.assertEqual((alt['rg_ako_c_standin']['basic'], alt['rg_ako_c_standin']['dc']), ('negotiate', 19))
        self.assertEqual((alt['rg_lounge_c_guest']['basic'], alt['rg_lounge_c_guest']['dc']), ('perform', 16))

    def test_stuck_links(self):
        """鄰格只有別的連接格（或牆、上鎖的門）的樓梯找得出來；改好的正式包一格都沒有。"""
        old = {'layout': ['####%####', '#><H..3.#', '###+###+#'], 'links': [{'at': [[1, 1]], 'to': 'a'}, {'at': [[2, 1]], 'to': 'b'}, {'at': [[3, 1]], 'to': 'a'}]}
        self.assertEqual(maps.stuck_links(old), [(1, 1), (2, 1)])
        self.assertEqual([(m['id'], s['id'], p) for m in self.c['special_map'] for s in m['sheets'] for p in maps.stuck_links(s)], [])


if __name__ == '__main__':
    unittest.main()

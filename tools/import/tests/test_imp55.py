"""IMP-55：地下層與地面相連（B117）、抹黑有地圖可放（B118）。

只比結構：沿街區的 exits 走（BFS），地下層與地面互相可達；出口兩頭成對；地圖的 E 標記和 exits 對得上；
F 標記沒有錯位（版面格子、標記表、街區 facilities 一致）；smear 至少有一張 special_map 的 fits 列它，
而且那張圖每一張用到的圖都有 E 與 G（引擎 sheetsFor 的條件）。
dev/work/IMP-55.md。
"""
import json
import os
import unittest
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'import', 'out')

UNDER = {'b_under_platform_market', 'b_under_drain_hall', 'b_under_relay', 'b_under_bookstreet', 'b_under_backbone', 'b_under_sanctum_front'}
LINKS = {  # 地面端的 E → 地下層（LAYOUTS 41 節）
    ('b_hive_atrium', 'E4'): 'b_under_platform_market',
    ('b_kabuki42_mid_south', 'E3'): 'b_under_platform_market',
    ('b_oldport_container_city', 'E3'): 'b_under_drain_hall',
    ('b_crown_service', 'E2'): 'b_under_drain_hall',
}
SMEAR_MAPS = {'map_club', 'map_hotel', 'map_office_floor', 'map_mansion', 'map_studio'}


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def net_blocks():
    """網內的區（district.net，0cr）的街區：不用出口和現實相連，只從潛入去。"""
    return {b for d in load('district.json') if d.get('net') is True for b in d.get('blocks', [])}


def graph():
    g = {}
    net = net_blocks()
    for b in load('block.json'):
        if b['id'] in net:
            continue
        g[b['id']] = {x['to'] for x in (b.get('exits') or {}).values()}
    return g


def reach(g, start):
    seen, q = {start}, deque([start])
    while q:
        n = q.popleft()
        for m in g.get(n, ()):
            if m not in seen:
                seen.add(m)
                q.append(m)
    return seen


class UndergroundConnected(unittest.TestCase):
    def test_under_reaches_ground_and_back(self):
        g = graph()
        ground = set(g) - UNDER
        under_start = reach(g, 'b_under_platform_market')
        self.assertTrue(UNDER <= under_start, '地下層六塊與連到的橋接區都從月台市走得到')
        self.assertIn('b_hive_tower4', under_start)   # 地面的蜂巢（under 出身走出去就到）
        self.assertIn('b_kabuki42_mid_south', under_start)
        # 地面每個街區（不含橋接區 br_）都走得到地下層，反過來也是
        for src in ('b_hive_tower4', 'b_oldport_container_city', 'b_crown_service', 'b_kabuki42_mid_south'):
            r = reach(g, src)
            self.assertIn('b_under_platform_market', r, src)
            self.assertIn('b_under_drain_hall', r, src)
        # 地面的 57 個街區（含橋接區）全部在 under 出身走得到的範圍裡
        self.assertTrue(ground <= under_start, sorted(ground - under_start))

    def test_links_are_paired_and_marks_match_map(self):
        blocks = {b['id']: b for b in load('block.json')}
        maps = {m['id']: m for m in load('special_map.json')}
        for (blk, eid), under in LINKS.items():
            ex = blocks[blk]['exits'][eid]
            self.assertEqual(ex['to'], under, (blk, eid))
            back = blocks[under]['exits'][ex['arrive']]
            self.assertEqual(back, {'to': blk, 'arrive': eid}, (blk, eid))
            cells = {c['id']: c for c in maps['map_' + blk]['sheets'][0]['cells']}
            self.assertEqual(cells[eid]['mark'], 'E')
            self.assertEqual(cells[eid].get('kind'), 'exit')
            self.assertNotIn(eid, blocks[blk].get('facilities', {}))

    def test_exit_cells_match_layout(self):
        """每張街區圖：E 標記的格子在版面上是 E、F 標記是 F；exits 的鍵就是圖上的 E；facilities 的鍵就是圖上的 F。"""
        blocks = {b['id']: b for b in load('block.json')}
        for m in load('special_map.json'):
            if m.get('kind') != 'block':
                continue
            sh = m['sheets'][0]
            for c in sh['cells']:
                x, y = c['at']
                self.assertEqual(sh['layout'][y][x], c['mark'], (m['id'], c['id']))
            b = blocks[m['id'].removeprefix('map_')]
            # 潛入的落點（net_site 的 marker，0cr：網內的街區的 E 通往潛入的去處）也是圖上的 E，不在 exits 裡
            landing = {s['marker'] for s in load('net_site.json') if s.get('block') == b['id'] and s.get('marker')}
            self.assertEqual({c['id'] for c in sh['cells'] if c['mark'] == 'E'}, set(b.get('exits', {})) | landing, m['id'])
            self.assertEqual({c['id'] for c in sh['cells'] if c['mark'] == 'F'}, set(b['facilities']), m['id'])
            # F 要連號、照由上到下、由左到右（引擎的 specialMapProblems）
            fs = sorted((c['at'][1], c['at'][0], c['id']) for c in sh['cells'] if c['mark'] == 'F')
            self.assertEqual([x[2] for x in fs], [f'F{i + 1}' for i in range(len(fs))], m['id'])

    def test_site_froms_still_point_at_facilities(self):
        blocks = {b['id']: b for b in load('block.json')}
        for s in load('site.json'):
            for e in s.get('entries', []):
                f = e['from']
                if 'block' in f:
                    self.assertIn(f['facility'], blocks[f['block']]['facilities'], (s['id'], e['id']))
        well = next(s for s in load('site.json') if s['id'] == 'st_well')
        under = next(e for e in well['entries'] if e['id'] == 'underground')
        self.assertEqual(under['from'], {'block': 'b_under_platform_market', 'facility': 'F8'})
        shaft = next(s for s in load('site.json') if s['id'] == 'st_mech_layer')
        self.assertEqual(next(e for e in shaft['entries'] if e['id'] == 'shaft')['from'], {'block': 'b_under_platform_market', 'facility': 'F7'})

    def test_pack_matches(self):
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            pack = json.load(f)
        g = {b['id']: {x['to'] for x in (b.get('exits') or {}).values()} for b in pack['content']['block']}
        self.assertIn('b_hive_atrium', reach(g, 'b_under_platform_market'))
        self.assertIn('b_under_platform_market', reach(g, 'b_hive_tower4'))


class SmearHasMaps(unittest.TestCase):
    def test_smear_fits_at_least_one_map(self):
        maps = load('special_map.json')
        fit = {m['id'] for m in maps if 'smear' in (m.get('fits') or [])}
        self.assertTrue(fit)
        self.assertEqual(fit, SMEAR_MAPS)

    def test_first_sheet_has_entry_and_guard(self):
        """sheetsFor（engine/src/features/fixer/gen.ts）：用到的每一張要有 E 與 G。抹黑的決定性一步在輿論，沒有地圖標記要求。
        每張圖至少第一張合格（現實階段只有一個時一定放得下）。"""
        for m in load('special_map.json'):
            if m['id'] in SMEAR_MAPS:
                marks = {c['mark'] for c in m['sheets'][0]['cells']}
                self.assertTrue({'E', 'G'} <= marks, m['id'])

    def test_pack_matches(self):
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            pack = json.load(f)
        fit = {m['id'] for m in pack['content']['special_map'] if 'smear' in (m.get('fits') or [])}
        self.assertEqual(fit, SMEAR_MAPS)


if __name__ == '__main__':
    unittest.main()

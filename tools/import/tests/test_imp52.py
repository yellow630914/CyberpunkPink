"""IMP-52：住處補設施（DOWNTIME 7.2 表「設施」欄 → residence.facility；LAYOUTS 補三處住處用的設施）。

只比結構：9 處住處都有 facility、設施在街區裡、版面的 F 標記和總包的 special_map 對得上、七個出身的住處都有設施。
dev/work/IMP-52.md。
"""
import json
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'import', 'out')

NEW = {'rs_sakura_senbon_flat': ('b_sakuramachi_senbon', 'F9'), 'rs_kabuki42_lower_flat': ('b_kabuki42_lower', 'F9'), 'rs_rustbelt_garage': ('b_rustbelt_rose_station', 'F8')}


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


class ResidenceFacility(unittest.TestCase):
    def test_every_residence_has_facility_in_its_block(self):
        blocks = {b['id']: b for b in load('block.json')}
        res = load('residence.json')
        self.assertEqual(len(res), 9)
        for r in res:
            self.assertIn('facility', r, r['id'])
            self.assertIn(r['facility'], blocks[r['block']].get('facilities', {}), r['id'])

    def test_new_facilities_are_landmarks(self):
        blocks = {b['id']: b for b in load('block.json')}
        res = {r['id']: r for r in load('residence.json')}
        for rid, (blk, fid) in NEW.items():
            self.assertEqual((res[rid]['block'], res[rid]['facility']), (blk, fid))
            self.assertEqual(blocks[blk]['facilities'][fid]['type'], 'landmark')

    def test_new_facility_cells_match_map(self):
        maps = {m['id']: m for m in load('special_map.json')}
        for rid, (blk, fid) in NEW.items():
            cells = {c['id']: c for c in maps['map_' + blk]['sheets'][0]['cells']}
            c = cells[fid]
            x, y = c['at']
            self.assertEqual(maps['map_' + blk]['sheets'][0]['layout'][y][x], 'F')

    def test_origins_residence_has_facility(self):
        res = {r['id']: r for r in load('residence.json')}
        origins = load('origin.json')
        self.assertEqual(len(origins), 7)
        for o in origins:
            if 'residence' in o:
                self.assertIn('facility', res[o['residence']], o['id'])

    def test_pack_matches(self):
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            pack = json.load(f)
        self.assertTrue(all('facility' in r for r in pack['content']['residence']))


if __name__ == '__main__':
    unittest.main()

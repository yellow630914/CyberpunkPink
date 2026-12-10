"""0dc：夥伴的起始裝備（tools/import/world_people.py；NPCS 第 4 節「夥伴的起始裝備」表 → npc.kit；dev/work/0dc-partner-kit.md）。

convert_npcs() 讀設計書；haunts 要 out/ 的 block.json，所以在 out/ 的複本上跑（沒有 out/ 時略過）。
"""
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import world_people  # noqa: E402
from world_common import validate  # noqa: E402

OUT = os.path.join(IMPORT, 'out')

KIT = {
    'npc_xiaomai': 'wpn_generic_pistol_frame_v1', 'npc_zero': 'wpn_generic_pistol_frame_v1', 'npc_cheng': 'wpn_generic_pistol_frame_v1',
    'npc_penny': 'wpn_generic_pistol_frame_v1', 'npc_amber': 'wpn_generic_pistol_frame_v1', 'npc_akari': 'wpn_generic_pistol_frame_v1',
    'npc_yuzu': 'wpn_generic_pistol_frame_v1', 'npc_shiori': 'wpn_generic_pistol_frame_v1',
    'npc_nana': 'wpn_m1_issue_pistol', 'npc_mashiro': 'wpn_m1_issue_pistol', 'npc_ray': 'wpn_m1_issue_pistol',
    'npc_jo': 'wpn_m2_issue_pistol',
}


@unittest.skipUnless(os.path.isdir(OUT), '沒有 out/')
class Kit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        cls.out = os.path.join(cls.tmp, 'out')
        shutil.copytree(OUT, cls.out)
        cls.r = world_people.convert_npcs(out=cls.out)
        cls.by = {e['id']: e for e in cls.r['entries']}

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_twelve_partners_have_kit(self):
        for nid, wpn in KIT.items():
            self.assertEqual(self.by[nid]['kit'], [{'id': wpn}], nid)
            self.assertIn('kit：NPCS 4', self.by[nid]['note'])
            self.assertIn('4 夥伴的起始裝備', str(self.r['src'][nid]))

    def test_others_have_none(self):
        for nid, e in self.by.items():
            if nid not in KIT:
                self.assertNotIn('kit', e, nid)

    def test_validates(self):
        v = validate('npc', self.r['entries'], self.r['src'])
        self.assertEqual(v['rejected'], {})

    def test_rerun_identical(self):
        again = world_people.convert_npcs(out=self.out)
        self.assertEqual(again['entries'], self.r['entries'])
        self.assertEqual(again['src'], self.r['src'])


if __name__ == '__main__':
    unittest.main()

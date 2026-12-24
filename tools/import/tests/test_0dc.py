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
            kit = [k for k in self.by[nid]['kit'] if not k['id'].startswith('cs_')]   # 潛網者的構裝：fix-r52 E4（test_fix_decisions_d2）
            self.assertEqual(kit[0], {'id': wpn}, nid)   # 第一件是槍（0dc）
            self.assertTrue(len(kit) >= 3 and all(k['id'].startswith('wear_') for k in kit[1:]), nid)   # 其餘是衣物（0g1：上身、下身、鞋；連身服佔上下兩格）
            self.assertIn('4 夥伴的起始裝備', str(self.r['src'][nid]))

    def test_others_have_none(self):
        for nid, e in self.by.items():
            if nid not in KIT:
                self.assertEqual([k for k in e.get('kit', []) if not k['id'].startswith('cs_')], [], nid)

    def test_validates(self):
        v = validate('npc', self.r['entries'], self.r['src'])
        self.assertEqual(v['rejected'], {})

    def test_rerun_identical(self):
        again = world_people.convert_npcs(out=self.out)
        self.assertEqual(again['entries'], self.r['entries'])
        self.assertEqual(again['src'], self.r['src'])


if __name__ == '__main__':
    unittest.main()

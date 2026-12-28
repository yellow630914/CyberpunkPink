"""fix-decisions D2：潛網者的橋與甲板、構裝（NPCS 第 4 節 → npc.bridge、bridge_bp、deck_bp、kit；fix-r52 E4）、二手街車與開局的車（CHARACTER 2.3 節 → origin.start_vehicle）。"""
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import legacy_copy  # noqa: E402
import world_people  # noqa: E402
from lib import md  # noqa: E402
from world_common import load_doc  # noqa: E402

P30 = {'sensitivity': 30, 'tolerance': 30, 'craving': 30, 'docility': 30}
BRIDGES = {
    'npc_zero': 'cyb_orihime_standard_300', 'npc_cheng': 'cyb_hive_generic_100', 'npc_penny': 'cyb_hive_generic_100', 'npc_akari': 'cyb_hive_generic_200',
    'npc_sumire': 'cyb_orihime_standard_300', 'npc_yoi': 'cyb_nightingale_deepwater_silent_night', 'npc_nova': 'cyb_nightingale_deepwater_silent_night',
}

# 任務或角色資料寫明有橋、不是潛網者的五位（第 16 節；v0.1.7 E-6e）：只有橋、沒有甲板
ONLY = {
    'npc_ray': 'cyb_nectar_prototype_bloom', 'npc_mashiro': 'cyb_hizakura_service_s3', 'npc_shiori': 'cyb_orihime_standard_300',
    'npc_hikari': 'cyb_hizakura_service_s5', 'npc_fengfeng': 'cyb_orihime_standard_300',
}


class Bridges(unittest.TestCase):
    def test_table(self):
        doc = load_doc('NPCS')
        got, line = world_people._bridges(doc, md.headings(doc))
        self.assertEqual(got, {k: (v, P30, 'cyb_starter_deck_100') for k, v in BRIDGES.items()} | {k: (v, P30, None) for k, v in ONLY.items()})
        self.assertEqual(set(line), set(BRIDGES) | set(ONLY))

    def test_convert_only_netrunners(self):
        r = world_people.convert_npcs()
        for e in r['entries']:
            net = any(p['path'] == 'netrunner' for p in e.get('paths', []))
            self.assertEqual(net, e['id'] in BRIDGES, e['id'])
            self.assertEqual('夥伴的起始裝備' in str(r['src'][e['id']]), any(k['id'].startswith('wpn_') for k in e.get('kit', [])), e['id'])
            self.assertEqual(e.get('bridge_bp'), {**BRIDGES, **ONLY}.get(e['id']), e['id'])
            self.assertEqual(e.get('deck_bp'), 'cyb_starter_deck_100' if net else None, e['id'])
            self.assertEqual([k for k in e.get('kit', []) if k['id'].startswith('cs_')], [{'id': 'cs_starter_pistol_1'}] if net else [], e['id'])
            self.assertEqual(e.get('bridge'), P30 if net or e['id'] in ONLY else None, e['id'])
            self.assertEqual('潛網者的橋' in str(r['src'][e['id']]), net, e['id'])


class StartVehicle(unittest.TestCase):
    def test_only_nomad(self):
        self.assertEqual({k: v['start_vehicle'] for k, v in legacy_copy.parse_start_vehicles().items()}, {'車族': 'vh_street_used'})
        got = {o['id']: o.get('start_vehicle') for o in legacy_copy.convert()['origin'][0]}
        self.assertEqual({k: v for k, v in got.items() if v}, {'nomad': 'vh_street_used'})

    def test_other_tables_untouched(self):
        self.assertNotIn('vh_street_used', str(legacy_copy.parse_residences()) + str(legacy_copy.parse_start_furniture()))

    def test_missing_section(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'x.md')
            with open(p, 'w', encoding='utf-8') as f:
                f.write('## 2. 出身\n')
            self.assertEqual(legacy_copy.parse_start_vehicles(p), {})


if __name__ == '__main__':
    unittest.main()

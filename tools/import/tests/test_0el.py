"""0el：戰鬥消耗品、腳本、束帶、醫療包、特殊彈的 use／標籤／ammo（consumables.py 的對照表）。
來源：dev/work/盤點-道具效果落差.md 第 1～4、14 項；dev/work/0el-consumable-use.md；ITEMS 5.1、5.2、6 節。
不變式：(待編號)——正式包裡每一件有 use 的消耗品，戰鬥裡看得到「用」（engine/tests/features/0el-consumable-use.test.ts）。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import consumables  # noqa: E402

OUT = os.path.join(IMPORT, 'out', 'item.json')
E = consumables.ENTRIES


def items():
    with open(OUT, encoding='utf-8') as f:
        return {i['id']: i for i in json.load(f)}


class TestTable(unittest.TestCase):
    def test_counts(self):
        use_cons = [k for k, v in E.items() if 'use' in v and not k.startswith(('ammo_', 'tool_'))]
        self.assertEqual(len(use_cons), 72)   # 72 件戰鬥消耗品都有 use（誤報 2 在 0km-FU3 補了 use：net.delay_reinforce；迴圈攝影機 2 在 0kq-XA 補了 use：lost_track）
        self.assertEqual(len([k for k in E if k.startswith('it_script_')]), 30)
        self.assertEqual(len([k for k in E if k.startswith('ammo_')]), 6)
        self.assertEqual([k for k in E if k.startswith('tool_medkit')], ['tool_medkit_1', 'tool_medkit_2', 'tool_medkit_3'])

    def test_every_entry_has_source(self):
        for k, v in E.items():
            self.assertIn('5', v['basis'] + ' 5', k)
            self.assertTrue(v['basis'].startswith(('5.1', '5.2', '6 節')), k)

    def test_loop_camera_uses_lost_track(self):
        # 0kq-XA：迴圈攝影機 I、II 的內海一半用「一個敵人看不到你」（狀態 lost_track；II 持續兩回合）；現實那一半仍寫不出，留 engine-gap
        for k, turns in (('it_script_loop_camera_1', None), ('it_script_loop_camera_2', 2)):
            st = E[k]['use']['effects'][-1]
            self.assertEqual(st, {'op': 'status', 'status': 'lost_track', **({'turns': turns} if turns else {})})
            self.assertEqual(E[k]['use']['modes'], ['net'])
            self.assertEqual(E[k]['tags'], ['script'])
            self.assertTrue(any(g[0] == 'engine-gap' for g in E[k]['gaps']))

    def test_false_alarm_delays_reinforcements(self):
        # 0km-FU3：誤報 I 晚一回合、II 晚兩回合（效果 net.delay_reinforce）；核心的 callIn 不讀，記 engine-gap
        for g in (1, 2):
            e = E[f'it_script_false_alarm_{g}']
            self.assertEqual(e['use']['effects'], [{'op': 'net.delay_reinforce', 'rounds': g}])
            self.assertEqual(e['use']['modes'], ['net'])
            self.assertEqual(e['tags'], ['script'])
            self.assertTrue(any(x[0] == 'engine-gap' and 'callIn' in x[2] for x in e['gaps']))


class TestOutput(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.it = items()

    def test_all_script_tags(self):
        scripts = [i for k, i in self.it.items() if k.startswith('it_script_')]
        self.assertEqual(len(scripts), 30)
        for i in scripts:
            self.assertIn('script', i['tags'], i['id'])
        self.assertNotIn('script', self.it['it_noise_pack'].get('tags', []))

    def test_restraint_medkit(self):
        self.assertEqual(self.it['it_zip_tie']['tags'], ['restraint'])
        self.assertEqual(self.it['it_bridge_lock']['tags'], ['restraint'])
        self.assertIs(self.it['it_bridge_lock']['consumable'], False)
        for g in (1, 2, 3):
            self.assertIn('medkit', self.it[f'tool_medkit_{g}']['tags'])

    def test_ammo(self):
        for k in ('ammo_ap_round', 'ammo_hollow_point', 'ammo_neural_round', 'ammo_em_round', 'ammo_incendiary_round', 'ammo_honey_round'):
            a = self.it[k]['ammo']
            self.assertTrue(a['fits'] and isinstance(a['fx'], dict), k)
        self.assertEqual(self.it['ammo_ap_round']['ammo']['fx'], {'pierce': 2})
        self.assertNotIn('neural_gun', self.it['ammo_neural_round']['ammo']['fits'])
        self.assertIn('neural_gun', self.it['ammo_honey_round']['ammo']['fits'])

    def test_grenade_numbers(self):
        dice = lambda k: self.it[k]['use']['effects'][0]['dice']  # noqa: E731
        self.assertEqual([dice(f'it_frag_grenade_{g}') for g in (1, 2, 3, 4)], [3, 3, 4, 5])
        self.assertEqual(self.it['it_frag_grenade_2']['use']['effects'][0]['hit'], 1)
        for g in (1, 2, 3, 4):
            u = self.it[f'it_frag_grenade_{g}']['use']
            self.assertEqual((u['ap'], u['target']), (2, 'foe_slot'))

    def test_medgel_and_coolant(self):
        self.assertEqual([self.it[f'it_medgel_{g}']['use']['effects'][0]['amount'] for g in (1, 2, 3, 4)], [8, 12, 16, 24])
        self.assertEqual(self.it['it_medgel_1']['use']['ap_other'], 2)
        self.assertEqual(self.it['it_coolant_4']['use']['effects'][0], {'op': 'afterglow', 'layers': -2})
        self.assertEqual(self.it['it_coolant_1']['drug']['addiction']['per_dose'], 2)

    def test_no_use_for_nonbattle(self):
        for k in ('it_street_noodles', 'it_headlamp', 'it_suppressant', 'it_quest_oldnet_map'):
            self.assertNotIn('use', self.it[k])

    def test_unresolved_recorded(self):
        with open(os.path.join(IMPORT, 'out', 'item.unresolved.json'), encoding='utf-8') as f:
            u = json.load(f)['unresolved']
        ids = {x['id'] for x in u if x['class'] in ('engine-gap', 'approx', 'ambiguous')}
        for k in ('it_script_loop_camera_1', 'it_script_false_alarm_2', 'it_bridge_lock', 'tool_medkit_2', 'ammo_honey_round', 'it_pleasure_smoke_communion_3'):
            self.assertIn(k, ids)

    def test_source_recorded(self):
        with open(os.path.join(IMPORT, 'out', 'item.src.json'), encoding='utf-8') as f:
            s = json.load(f)
        s = s.get('src', s)
        self.assertIn('use_mechanics', s['it_frag_grenade_2'])
        self.assertIn('docs/gear/ITEMS.md', s['it_frag_grenade_2']['use_mechanics'])


if __name__ == '__main__':
    unittest.main()

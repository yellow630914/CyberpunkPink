"""0ic：背包裡的工具的被動效果、一瓶幾次（uses）、跟拍蜂的 camera、七個環境狀態、說明對照引擎。
來源：dev/work/0ic-items-engine.md；ITEMS 6、7.3 節；DATA 3.3 節。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import consumables  # noqa: E402
import toys  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(IMPORT))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
STATUSES = os.path.join(ROOT, 'engine', 'data', 'rules', 'battle_statuses.json')


def content():
    with open(PACK, encoding='utf-8') as f:
        return json.load(f)['content']


class TestToolEffects(unittest.TestCase):
    def setUp(self):
        self.it = {e['id']: e for e in content()['item']}

    def test_medkits_carry_first_aid_effect_with_grade(self):
        for g in (1, 2, 3):
            self.assertEqual(self.it[f'tool_medkit_{g}']['effects'], [{'check': {'tags': ['first_aid']}, 'amount': g, 'best': 'tool:medkit', 'label': '醫療包'}])

    def test_same_family_shares_best_key(self):
        for fam, ids in (('cracker', ('tool_cracker_2', 'tool_cracker_3')), ('appraiser', ('tool_appraiser_2', 'tool_appraiser_3'))):
            for i in ids:
                self.assertEqual(self.it[i]['effects'][0]['best'], f'tool:{fam}')

    def test_only_tools_and_accessories_carry_effects(self):
        for e in self.it.values():
            if e.get('effects'):
                self.assertIn(e['category'], ('tool', 'accessory'), e['id'])

    def test_tools_without_hooks_are_reported_not_guessed(self):
        for i in ('tool_relay', 'tool_drone_repair_kit'):   # 0km-W14：開鎖、攀爬、無人機指揮、模仿聲音有了檢定標籤，寫了效果；這兩件還沒有功能讀它們
            self.assertNotIn('effects', self.it[i], i)
            self.assertTrue(consumables.fields_of(i)['gaps'], i)

    def test_camera_sources(self):
        for i in ('tool_camera_arm', 'tool_camera_arm_2', 'tool_camera_arm_3'):
            self.assertEqual(self.it[i]['camera'], 'arm')
        for i in ('tool_follow_bee_2', 'tool_follow_bee_3'):
            self.assertEqual(self.it[i]['camera'], 'drone')


class TestUses(unittest.TestCase):
    def test_uses_on_toys(self):
        it = {e['id']: e for e in content()['item']}
        for i, n in (('it_toy_spray_latex', 3), ('it_toy_bondage_tape', 5), ('it_toy_dual_lube', 5), ('it_toy_pheromone_perfume', 3)):
            self.assertEqual(it[i]['uses'], n, i)
            self.assertIs(it[i]['consumable'], True, i)
        self.assertIs(it['it_toy_candle']['consumable'], True)
        self.assertNotIn('uses', it['it_toy_candle'])
        self.assertEqual(toys.scene_of('it_toy_massage_oil')['uses'], 5)


class TestStatuses(unittest.TestCase):
    def test_environment_statuses_exist(self):
        with open(STATUSES, encoding='utf-8') as f:
            ids = {s['id'] for s in json.load(f)}
        for i in ('poison', 'suffocation', 'poison_gas', 'dust', 'cold', 'heat', 'radiation'):
            self.assertIn(i, ids)


class TestDescAlign(unittest.TestCase):
    def test_quickhack_descriptions_follow_engine(self):
        qh = {e['id']: e for e in content()['quickhack']}
        self.assertNotIn('改成你指定', qh['cs_lure']['desc'])
        self.assertIn('少 1 點行動點', qh['cs_disarm']['desc'])
        self.assertNotIn('不能換檔', qh['cs_push_gear']['desc'])
        self.assertIn('戰鬥中沒有效果', qh['cs_false_alarm']['desc'])


if __name__ == '__main__':
    unittest.main()

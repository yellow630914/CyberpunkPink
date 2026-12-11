"""0eo、0ep：成人道具的 scene（toys.py）、飾品的 style／effects（accessories.py）、護甲設計圖的 quick／conceal／long／免疫（armor_extra.py）。
來源：dev/work/盤點-道具效果落差.md 第 9、11～13、22 項；dev/work/0eo-0ep-items.md；ITEMS 7.3、7.2、3.3 節。
不變式 3113、3114——每件成人道具都有 scene；規格有風格標籤的飾品都有 style。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import accessories  # noqa: E402
import armor_extra  # noqa: E402
import toys  # noqa: E402

OUT = os.path.join(IMPORT, 'out')


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return {i['id']: i for i in json.load(f)}


class TestToyTable(unittest.TestCase):
    def test_every_entry_has_source_and_valid_ap(self):
        self.assertEqual(len(toys.ENTRIES), 109)
        for k, v in toys.ENTRIES.items():
            self.assertTrue(v['basis'].startswith('7.3 節 '), k)
            self.assertIn(v['scene']['ap'], (0, 1, 2), k)
            for cls, text, why in v['gaps']:
                self.assertEqual(cls, 'engine-gap', k)

    def test_link_has_parts(self):
        for k, v in toys.ENTRIES.items():
            s = v['scene']
            if 'link' in s:
                self.assertTrue('as_part' in s or 'my_part' in s, k)   # readSceneDef：link 要有部位
                self.assertTrue(s.get('their_part'), k)
            if 'their_part' in s:
                self.assertTrue('as_part' in s or 'my_part' in s, k)


class TestOutput(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = load('item.json')
        cls.bps = load('blueprint.json')

    def test_every_toy_has_scene(self):
        toy = [i for i in self.items.values() if i.get('category') == 'toy']
        self.assertEqual(len(toy), 109)
        self.assertEqual([i['id'] for i in toy if 'scene' not in i], [])

    def test_toy_examples(self):
        # DATA 3.3 節的範例（脈衝環）與 ITEMS 7.3 節的資料範例（真空繭）
        self.assertEqual(self.items['it_toy_pulse_ring']['scene'], {'ap': 1, 'as_part': 'toy', 'their_part': ['front', 'addon', 'chest'], 'on_use': {'their_load': '1d6', 'fit': 2}, 'link': {'their_load': '1d6'}})
        c = self.items['it_toy_vacuum_cocoon']['scene']
        self.assertEqual((c['ap'], c['on_use']), (2, {'their_load': '1d6', 'fit': 4, 'initiative': 10}))
        self.assertEqual(c['state'], {'id': 'cocoon', 'blocks': ['hand_l', 'hand_r', 'legs'], 'load_mult': 0.1})

    def test_accessory_style(self):
        acc = [i for i in self.items.values() if i.get('category') == 'accessory']
        self.assertEqual(len(acc), 73)
        no_style = sorted(i['id'] for i in acc if 'style' not in i)
        self.assertEqual(len(no_style), 9)   # 風格欄寫「—」的 9 件
        for i in acc:
            if 'style' in i:
                self.assertIsInstance(i['style']['value'], (int, float), i['id'])
        self.assertEqual(self.items['acc_spiked_collar']['style']['value'], 1)
        self.assertEqual(self.items['acc_guild_bronze_badge']['style']['value'], 0)   # 有條件的不放寬

    def test_accessory_slots_and_effects(self):
        neck = [i for i in self.items.values() if 'acc:neck' in i.get('tags', [])]
        leg = [i for i in self.items.values() if 'acc:leg' in i.get('tags', []) and i.get('category') == 'accessory']
        self.assertEqual((len(neck), len(leg)), (22, 13))
        self.assertEqual(sorted(i['id'] for i in self.items.values() if i.get('category') == 'accessory' and 'effects' in i), sorted(k for k, v in accessories.ENTRIES.items() if v.get('effects')))
        self.assertEqual(self.items['acc_emg_leg_band']['effects'], [{'mod': 'initiative', 'amount': 3}])

    def test_armor_fields(self):
        b = self.bps
        for k in ('arm_tactical_vest_2', 'arm_tactical_vest_3', 'arm_gunspirit_vest_3', 'arm_gunspirit_vest_4'):
            self.assertEqual(b[k]['quick'], 2, k)
        self.assertEqual(b['arm_ranger_vest_4']['quick'], 3)
        self.assertEqual((b['arm_long_coat_2']['conceal'], b['arm_long_coat_2']['long']), (5, True))
        self.assertEqual(b['arm_qipao_3']['conceal_add'], 2)
        self.assertEqual(b['arm_headmaid_gown_4']['conceal_add'], 4)
        self.assertNotIn('conceal', b['arm_qipao_3'])
        self.assertEqual([e['unit_tag'] for e in b['arm_gas_mask_3']['effects']], ['immune:poison', 'immune:suffocation'])
        self.assertNotIn('effects', b['arm_wasteland_cloak_1'])

    def test_sources_recorded(self):
        with open(os.path.join(OUT, 'item.src.json'), encoding='utf-8') as f:
            src = json.load(f)
        s = src.get('entries', src) if isinstance(src, dict) else src
        self.assertIn('7.3', s['it_toy_pulse_ring']['scene_mechanics'])
        self.assertIn('7.2', s['acc_emg_leg_band']['accessory_mechanics'])


class TestArmorParse(unittest.TestCase):
    def test_parse(self):
        f, g = armor_extra.fields_of('x', '中，重量 3。快取格 +2。例：3／5～6。')
        self.assertEqual(f, {'quick': 2})
        f, g = armor_extra.fields_of('x', '輕，重量 2。藏匿量 5；扣上時全身的曝露度算 0～1。')
        self.assertEqual(f, {'conceal': 5, 'long': True})
        f, g = armor_extra.fields_of('x', '中，重量 3。藏匿量 +2（襯裙）。')
        self.assertEqual(f, {'conceal_add': 2})


if __name__ == '__main__':
    unittest.main()

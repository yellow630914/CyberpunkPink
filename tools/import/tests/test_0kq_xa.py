"""0kq-XA：裝備的近似與補機制（武器設計圖的 effects 讀法、正式輸出裡的各件）。

用暫存的假文件測武器設計圖「基礎」欄的 `effects` 讀法；再讀 build_all 的輸出確認各件的欄位。
"""
import json
import os
import unittest

from tests.test_slice_b import BRANDS, convert_text
from tests.test_items_fields import WP_HEAD

IMPORT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK = os.path.join(os.path.dirname(os.path.dirname(IMPORT)), 'engine', 'packs', 'base', 'pack.json')


class WeaponBlueprintEffects(unittest.TestCase):
    def test_effects_json_in_basis_column(self):
        c = convert_text(BRANDS + WP_HEAD + '| 準槍 | `wpn_aim` | 黑泉 | I | 槍管＋機構＋板材（皆） | 感測器 | 3d6 物理。`effects`：`[{"battle_status":"last_shot_aim"}]` | 1 | 1.5 | 副武器 | 登記 | 210 | 130 |\n')
        e = [x for x in c.out['blueprint'] if x['id'] == 'wpn_aim'][0]
        self.assertEqual(e['effects'], [{'battle_status': 'last_shot_aim'}])

    def test_no_effects_when_not_written(self):
        c = convert_text(BRANDS + WP_HEAD + '| 平槍 | `wpn_flat` | 黑泉 | I | 槍管＋機構＋板材（皆） | 感測器 | 3d6 物理 | 1 | 1.5 | 副武器 | 登記 | 210 | 130 |\n')
        e = [x for x in c.out['blueprint'] if x['id'] == 'wpn_flat'][0]
        self.assertNotIn('effects', e)


class Pack(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.c = json.load(f)['content']
        cls.bp = {b['id']: b for b in cls.c['blueprint']}
        cls.it = {i['id']: i for i in cls.c['item']}

    def test_no_unfinished_marker_in_gear_text(self):
        for e in list(self.bp.values()) + list(self.it.values()):
            self.assertNotIn('未生效', e.get('desc', ''), e['id'])

    def test_last_shot_effects(self):
        self.assertEqual(self.bp['wpn_last_shot']['effects'], [{'battle_status': 'last_shot_aim'}])

    def test_thermal_blueprints(self):
        for i in ('wpn_torch_dragon_3', 'wpn_torch_dragon_4', 'wpn_plasma_sword_knight', 'wpn_plasma_sword_lord'):
            self.assertEqual(self.bp[i]['fx'], {'type': 'thermal'}, i)

    def test_shell_backplate_sleep(self):
        for i in ('cyb_shell_backplate_sprout', 'cyb_shell_backplate_bloom'):
            self.assertIn({'stat': 'sleep_recover_pct', 'amount': 5, 'label': '甲殼癒合'}, self.bp[i]['effects'], i)

    def test_cat_paw_and_silver_pack_actions(self):
        for i in ('cyb_cat_paw_mod1', 'cyb_cat_paw_mod2', 'cyb_cat_paw_mod3'):
            a = self.bp[i]['battle']['actions'][0]
            self.assertEqual((a['ap'], a['uses']), (0, {'battle': 1}), i)
            self.assertEqual(a['do'][0], {'op': 'status', 'status': 'claw_burst'}, i)
        for i in ('cyb_bio_claw_sprout', 'cyb_bio_claw_bloom'):
            self.assertNotIn('battle', self.bp[i], i)
        a = self.bp['cyb_silver_duty_pack']['battle']['actions'][0]
        self.assertEqual((a['ap'], a['uses']), (2, {'battle': 1}))

    def test_coolant_caps_sync(self):
        for n in (1, 2, 3, 4):
            self.assertIn({'stat': 'sync_cap_max', 'amount': -2}, self.it[f'it_coolant_{n}']['drug']['side'])

    def test_grapple_gun_athletics(self):
        self.assertEqual(self.it['tool_grapple_gun']['effects'][0]['check'], {'skills': ['athletics']})


if __name__ == '__main__':
    unittest.main()

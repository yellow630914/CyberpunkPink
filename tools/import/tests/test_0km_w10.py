"""0km-W10：載具的效果欄位（咆哮 on_call、夜櫻 effects、騾子 hackable）。
依據 dev/work/0km-plan.md 3.17、G13；docs/gear/ITEMS.md 14.3 節。items.py 的 VEHICLE_FX 與轉出來的正式包。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import items  # noqa: E402

PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
HOWL = ['vh_howl_2', 'vh_howl_3', 'vh_howl_used']
YOZ = ['vh_yozakura_2', 'vh_yozakura_3', 'vh_yozakura_used']
MULE = ['vh_mule_2', 'vh_mule_3', 'vh_mule_used']


def vehicles():
    with open(PACK, encoding='utf-8') as f:
        return {e['id']: e for e in json.load(f)['content']['vehicle']}


class VehicleFx(unittest.TestCase):
    def test_family_lookup(self):
        for vid in HOWL:
            self.assertIn('on_call', items.vehicle_fx_of(vid))
        for vid in YOZ:
            self.assertIn('effects', items.vehicle_fx_of(vid))
        for vid in MULE:
            self.assertEqual(items.vehicle_fx_of(vid), {'hackable': False})
        for vid in ('vh_street_1', 'vh_sedan_1', 'vh_rigged_2', 'vh_cloudshuttle_3'):
            self.assertEqual(items.vehicle_fx_of(vid), {}, vid)

    def test_howl_strike_is_three_dice_not_a_formula(self):
        # strike 的 dice 是「幾顆 d6」：寫成 '3d6' 會被當公式擲出一個總和當骰數
        for vid in HOWL:
            strike = vehicles()[vid]['on_call'][0]
            self.assertEqual(strike, {'op': 'strike', 'dice': 3, 'type': 'physical', 'hit': 'mod:reflex+skill:piloting'})
            self.assertEqual(vehicles()[vid]['on_call'][1], {'op': 'shift', 'dir': 'push', 'n': 1, 'if': 'hit'})

    def test_yozakura_passive_same_best(self):
        for vid in YOZ:
            self.assertEqual(vehicles()[vid]['effects'],
                             [{'check': {'skills': ['perform', 'intimidate'], 'at': ['sakuramachi']}, 'amount': 1, 'best': 'vehicle:yozakura'}])

    def test_mule_not_hackable(self):
        for vid in MULE:
            self.assertIs(vehicles()[vid]['hackable'], False)

    def test_others_untouched(self):
        for vid, e in vehicles().items():
            if vid in HOWL + YOZ + MULE:
                continue
            for k in ('on_call', 'effects', 'hackable'):
                self.assertNotIn(k, e, vid)

    def test_values_are_independent_copies(self):
        a = items.vehicle_fx_of('vh_howl_2')['on_call']
        self.assertEqual(a, items.vehicle_fx_of('vh_howl_3')['on_call'])


if __name__ == '__main__':
    unittest.main()

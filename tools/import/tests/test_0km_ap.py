"""0km-AP：0km／0kn 剩下的近似與捨棄（使用者 2026-12-18）的匯入資料。
來源：dev/work/0km-AP.md；dev/work/0kn-scene-items.md M 類；docs/gear/ITEMS.md 4.2 節（犰狳、火花、鏽水、諦聽）、7.2 節（三件飾品）、7.3 節。
不變式 3941–3948（dev/invariants.md）：
  成人道具的「算數」標籤寫在狀態的 grants 與有回合數的 grant、飾品的 scene_passive.grants；三件飾品的場後代價已決定捨棄；
  藥照近似寫（火花餘韻 +1、犰狳開場感載 5、鏽水抵抗壓制、醫療包補充價捨棄、諦聽只對失去回合的人）。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(IMPORT))
sys.path.insert(0, IMPORT)

import accessories  # noqa: E402
import consumables  # noqa: E402
import toys  # noqa: E402


def states(k):
    st = toys.ENTRIES[k]['scene'].get('state')
    return [st] if isinstance(st, dict) else list(st or [])


def drugs():
    with open(os.path.join(IMPORT, 'dict', 'drugs.json'), encoding='utf-8') as f:
        return json.load(f)['entries']


class TestGrantsInToyTable(unittest.TestCase):
    def test_hood_makes_the_wearer_a_doll(self):
        st = states('it_toy_sensory_deprivation_hood')
        self.assertEqual([s['id'] for s in st], ['blind', 'deaf'])
        self.assertEqual(st[0]['grants'], ['tag:tg_doll'])
        self.assertNotIn('grants_to', st[0])   # 戴的人是對象，標籤算在他身上

    def test_vtuber_mask_grants_skin_and_style_to_the_placer(self):
        (st,) = states('it_toy_vtuber_mask')
        self.assertEqual(st['grants'], ['skin', 'style:vtuber'])
        self.assertEqual(st['grants_to'], 'by')   # 面罩是自己戴的
        self.assertEqual(st['after_to'], 'by')   # 被回報（Q）照舊

    def test_style_items_grant_picked_style(self):
        for k, want in (('it_toy_costume_swap_pack', ['style:@pick']), ('it_toy_hologram_wardrobe', ['style:@pick']), ('it_toy_cosplay_print_out', ['style:cosplay'])):
            (st,) = states(k)
            self.assertEqual((st['grants'], st['grants_to']), (want, 'by'), k)
            self.assertEqual(st['load_mult'], 0, k)   # 只是標籤，不加感載
            self.assertEqual(st.get('blocks', []), [], k)

    def test_beastform_is_a_timed_grant(self):
        sc = toys.ENTRIES['it_toy_hologram_beastform']['scene']
        self.assertEqual(sc['effect']['fx'], [{'kind': 'grant', 'on': 'self', 'tag': 'beast'}])
        self.assertEqual(sc['effect']['circle_fit'], 3)
        self.assertEqual(toys.ENTRIES['it_toy_hologram_beastform']['gaps'], [])

    def test_only_these_toys_carry_state_grants(self):
        got = sorted(k for k in toys.ENTRIES if any('grants' in s for s in states(k)))
        self.assertEqual(got, ['it_toy_cosplay_print_out', 'it_toy_costume_swap_pack', 'it_toy_hologram_wardrobe', 'it_toy_sensory_deprivation_hood', 'it_toy_vtuber_mask'])

    def test_items_without_a_consumer_stay_gaps(self):
        for k in ('it_toy_transform_bracelet', 'it_toy_shapeshift_skin', 'it_toy_stethoscope', 'it_toy_tentacle_gloves'):
            self.assertTrue(toys.ENTRIES[k]['gaps'], k)
            self.assertFalse(any('grants' in s for s in states(k)), k)


class TestAccessories(unittest.TestCase):
    def test_hologram_ring_grants_skin(self):
        e = accessories.ENTRIES['acc_hologram_ring']
        self.assertEqual(e['scene_passive'], {'grants': ['skin']})

    def test_three_after_costs_are_decided_dropped(self):
        for k in ('acc_monitor_choker', 'acc_hologram_ring', 'acc_translator_ear_clip'):
            texts = [(g[1], g[2]) for g in accessories.ENTRIES[k]['gaps']]
            dropped = [t for t in texts if '已決定捨棄' in t[1]]
            self.assertEqual(len(dropped), 1, k)
            self.assertIn('2026-12-18', dropped[0][1], k)
            self.assertIn('0km-AP', dropped[0][1], k)


class TestDrugs(unittest.TestCase):
    def test_spark_keeps_edge_and_gap_says_glow(self):
        d = drugs()['drug_spark']
        self.assertIn({'battle_status': 'spark_edge'}, d['drug']['effects'])
        self.assertTrue(any('spark_glow' in g for g in d['gaps']))

    def test_armadillo_opens_with_five_load(self):
        d = drugs()['drug_armadillo']
        self.assertIn({'battle_status': 'armadillo_load'}, d['drug']['effects'])
        self.assertIn({'stat': 'bridge_tolerance', 'amount': 20}, d['drug']['effects'])
        self.assertTrue(any('5 點感載' in g and '不看慾求 60' in g for g in d['gaps']))

    def test_rust_water_resists_suppression(self):
        d = drugs()['drug_rust_water']
        tags = [x for x in d['drug']['effects'] if x.get('check', {}).get('tags')]
        self.assertEqual(tags, [{'check': {'tags': ['resist:suppressed']}, 'amount': 2, 'label': '鏽水（抵抗壓制）'}])
        self.assertNotIn('resist:fear', json.dumps(d, ensure_ascii=False))

    def test_listener_only_for_lost_turn(self):
        d = drugs()['drug_listener']
        self.assertEqual(d['use']['needs'], {'status': ['lose_turn']})
        self.assertTrue(any('已決定捨棄' in g for g in d['gaps']))

    def test_medkit_refill_is_decided_dropped(self):
        g = consumables.ENTRIES['tool_medkit_1']['gaps']
        self.assertEqual(g[0][1], '補充是價錢的三分之一')
        self.assertIn('已決定捨棄', g[0][2])
        self.assertEqual(len(g), 2)   # 戰鬥中急救的行動點那一條還在


class TestOutput(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(IMPORT, 'out', 'item.json'), encoding='utf-8') as f:
            cls.items = {i['id']: i for i in json.load(f)}

    def test_descriptions_follow_the_approximations(self):
        it = self.items
        self.assertIn('帶著餘韻時再 +1', it['drug_spark']['desc'])
        self.assertNotIn('多半顆', it['drug_spark']['desc'])
        self.assertIn('抵抗壓制', it['drug_rust_water']['desc'])
        self.assertNotIn('恐懼', it['drug_rust_water']['desc'])
        self.assertNotIn('制伏', it['drug_listener']['desc'])
        self.assertNotIn('戰鬥外', it['drug_listener']['desc'])
        for g in (1, 2, 3):
            self.assertNotIn('三分之一', it[f'tool_medkit_{g}']['desc'])
        for k in ('acc_monitor_choker', 'acc_translator_ear_clip', 'acc_hologram_ring'):
            self.assertNotIn('代價', it[k]['desc'], k)

    def test_pack_items_carry_the_grants(self):
        it = self.items
        self.assertEqual(it['acc_hologram_ring']['scene_passive'], {'grants': ['skin']})
        self.assertEqual(it['it_toy_sensory_deprivation_hood']['scene']['state'][0]['grants'], ['tag:tg_doll'])
        self.assertEqual(it['it_toy_vtuber_mask']['scene']['state']['grants_to'], 'by')
        self.assertEqual(it['it_toy_hologram_beastform']['scene']['effect']['fx'][0]['tag'], 'beast')

    def test_drug_effects_in_pack(self):
        it = self.items
        self.assertIn({'battle_status': 'armadillo_load'}, it['drug_armadillo']['drug']['effects'])
        self.assertIn({'battle_status': 'spark_edge'}, it['drug_spark']['drug']['effects'])


if __name__ == '__main__':
    unittest.main()

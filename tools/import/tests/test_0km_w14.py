"""0km-W14：飾品與工具的被動（條件檢定、親和、曝露度、期限、旗標型數值）與 W12 交下來的道具資料。
依據 dev/work/0km-plan.md 3.25、3.27、5.1 W14 列；docs/log/DECISIONS.md 2026-12-18。
accessories.py／consumables.py 的 ENTRIES 與 fields_of，以及轉出來的正式包。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import accessories  # noqa: E402
import consumables  # noqa: E402

PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')


def items():
    with open(PACK, encoding='utf-8') as f:
        return {e['id']: e for e in json.load(f)['content']['item']}


SOCIAL = ('acc_oldport_pearl', 'acc_kunlun_yingluo', 'acc_couture_garter_belt', 'acc_gold_cufflinks')
MEDIA = ('acc_hologram_bowtie', 'acc_collab_thigh_highs', 'acc_streamer_bracelet', 'acc_idol_hairpin')


class Affinity(unittest.TestCase):
    def setUp(self):
        self.it = items()

    def test_eight_affinity_items(self):
        for i in SOCIAL:
            self.assertIn({'affinity': 'social', 'amount': 1}, self.it[i]['effects'], i)
        for i in MEDIA:
            self.assertIn({'affinity': 'media', 'amount': 1}, self.it[i]['effects'], i)
        found = {i for i, e in self.it.items() if any('affinity' in x for x in e.get('effects', []))}
        self.assertEqual(found, set(SOCIAL) | set(MEDIA))

    def test_affinity_is_not_a_check_effect(self):
        # 親和用第七種寫法，不要寫成 skills 的檢定（引擎照零件的親和讀，同類只取最大的一件）
        for i in SOCIAL + MEDIA:
            for x in self.it[i]['effects']:
                if 'affinity' in x:
                    self.assertEqual(set(x), {'affinity', 'amount'}, i)


class ConditionalChecks(unittest.TestCase):
    def setUp(self):
        self.it = items()

    def test_masterless_collar_place_and_faction(self):
        self.assertEqual(self.it['acc_masterless_collar']['effects'],
                         [{'check': {'skills': ['negotiate'], 'at': ['hive', 'under'], 'vs': ['nora']}, 'amount': 1}])

    def test_tokkou_armband_only_in_sakuramachi(self):
        self.assertEqual(self.it['acc_tokkou_armband']['effects'], [{'check': {'skills': ['negotiate'], 'at': ['sakuramachi']}, 'amount': 1}])

    def test_translator_ear_clip_outsider(self):
        self.assertEqual(self.it['acc_translator_ear_clip']['effects'], [{'check': {'skills': ['negotiate'], 'vs': ['outsider']}, 'amount': 1}])
        # 說明跟著近似改了
        self.assertIn('外地人', self.it['acc_translator_ear_clip']['desc'])

    def test_style_conditions(self):
        self.assertEqual(self.it['acc_hologram_ring']['effects'], [{'stat': 'style_value', 'amount': 1, 'if': [{'kind': 'style', 'tag': 'vtuber'}]}])
        self.assertIn({'stat': 'style_value', 'amount': 1, 'if': [{'kind': 'style', 'tag': 'maid'}]}, self.it['acc_guild_bronze_badge']['effects'])
        self.assertIn({'check': {'skills': ['negotiate'], 'vs': ['maids', 'hizakura']}, 'amount': 1}, self.it['acc_guild_bronze_badge']['effects'])

    def test_every_conditional_check_names_a_known_condition(self):
        for i, e in self.it.items():
            for x in e.get('effects', []):
                if 'check' in x:
                    self.assertLessEqual(set(x['check']), {'skills', 'tags', 'attrs', 'vs', 'at', 'style'}, i)

    def test_rust_water_and_ice_queen_kept(self):
        # 只確認：鏽水的威嚇抗性（W13）與冰后原型（FU1）還在
        with open(PACK, encoding='utf-8') as f:
            c = json.load(f)['content']
        tn = {e['id']: e for e in c['tuning']}
        self.assertIn('tn_ice_queen_proto', tn)
        self.assertIn('drug_rust_water', self.it)
        self.assertIn('intimidate', json.dumps(self.it['drug_rust_water'], ensure_ascii=False) + json.dumps(c.get('drug', []), ensure_ascii=False))


class Exposure(unittest.TestCase):
    def test_exposure_items(self):
        it = items()
        for i in ('acc_garter_stockings', 'acc_glow_fishnets', 'acc_body_chain'):
            self.assertEqual(it[i].get('acc_exposure'), 1, i)
        self.assertEqual(it['acc_couture_garter_belt'].get('acc_exposure'), 1)

    def test_accessories_never_use_clothing_exposure(self):
        # 核心不收飾品的 exposure（服裝才能寫），所以飾品只用 acc_exposure
        for i, e in items().items():
            if e.get('category') == 'accessory':
                self.assertNotIn('exposure', e, i)
                self.assertNotIn('covers', e, i)

    def test_acc_exposure_is_a_valid_range(self):
        for i, e in items().items():
            if 'acc_exposure' in e:
                self.assertEqual(e['category'], 'accessory', i)
                self.assertIn(e['acc_exposure'], (1, 2, 3), i)


class Expiry(unittest.TestCase):
    def test_week_stickers(self):
        it = items()
        for i in ('acc_hologram_leg_tattoo', 'acc_light_pattern_patch'):
            self.assertEqual(it[i]['expires_days'], 7, i)
            self.assertEqual(it[i]['category'], 'accessory', i)

    def test_only_accessories_expire(self):
        for i, e in items().items():
            if 'expires_days' in e:
                self.assertEqual(e['category'], 'accessory', i)


class FlagStats(unittest.TestCase):
    def setUp(self):
        self.it = items()

    def stat(self, item, name):
        return [x['amount'] for x in self.it[item].get('effects', []) if x.get('stat') == name]

    def test_bench_anywhere(self):
        for i in ('tool_mech_toolkit_1', 'tool_mech_toolkit_2', 'tool_mech_toolkit_3'):
            self.assertEqual(self.stat(i, 'bench_anywhere'), [1], i)
        self.assertEqual(self.stat('tool_portable_workbench', 'bench_anywhere'), [2])

    def test_off_bench_bonus_grows_with_grade(self):
        for g in (1, 2, 3):
            x = [e for e in self.it[f'tool_mech_toolkit_{g}']['effects'] if 'check' in e]
            self.assertEqual(x[0]['check'], {'tags': ['off_bench']})
            self.assertEqual(x[0]['amount'], g)
            self.assertEqual(x[0]['best'], 'tool:mech_toolkit')

    def test_bench_levels_share_one_best_key(self):
        keys = {e['best'] for i in ('tool_mech_toolkit_1', 'tool_mech_toolkit_2', 'tool_mech_toolkit_3', 'tool_portable_workbench')
                for e in self.it[i]['effects'] if e.get('stat') == 'bench_anywhere'}
        self.assertEqual(keys, {'tool:bench'})

    def test_cyber_strip_anywhere(self):
        self.assertEqual(self.stat('tool_cyber_toolkit_2', 'cyber_strip_anywhere'), [1])
        self.assertEqual(self.stat('tool_cyber_toolkit_3', 'cyber_strip_anywhere'), [1])

    def test_no_bridge_log(self):
        self.assertEqual(self.stat('tool_board', 'no_bridge_log'), [1])

    def test_check_tag_tools(self):
        want = {'tool_lockpick_set_1': ('mech_lock', 1), 'tool_lockpick_set_2': ('mech_lock', 2), 'tool_grapple_gun': ('climb', 2),
                'tool_backstage_chest': ('disguise', 2), 'tool_voice_bowtie': ('mimic_voice', 2),
                'tool_remote_console_2': ('drone_command', 2), 'tool_remote_console_3': ('drone_command', 3)}
        for i, (tag, n) in want.items():
            x = [e for e in self.it[i]['effects'] if 'check' in e][0]
            self.assertEqual((x['check'], x['amount']), ({'tags': [tag]}, n), i)

    def test_follow_bee_no_slot_gap(self):
        # 跟拍蜂不是召喚的無人機，本來就不佔欄位：不再留缺口
        for i in ('tool_follow_bee_2', 'tool_follow_bee_3'):
            self.assertFalse([g for g in consumables.fields_of(i)['gaps'] if '欄' in g[1] or '欄位' in g[1]], i)


class HandedFromW12(unittest.TestCase):
    def setUp(self):
        self.it = items()

    def test_medgel_treats(self):
        for g in (1, 2, 3, 4):
            self.assertIn({'op': 'treat'}, self.it[f'it_medgel_{g}']['use']['effects'], g)

    def test_bridge_lock(self):
        e = self.it['it_bridge_lock']
        self.assertIn('restraint', e['tags'])
        self.assertEqual(e['on_subdue'], [{'op': 'status', 'status': 'bridge_off'}])

    def test_collar_and_ring_battle_use(self):
        self.assertEqual(self.it['acc_pheromone_collar']['battle_use'], {'ap': 1, 'per_battle': 1, 'range': [1, 1], 'do': [{'op': 'load', 'amount': '1d6', 'type': 'neural'}]})
        self.assertEqual(self.it['acc_shock_ring']['battle_use'], {'ap': 1, 'per_battle': 1, 'range': [1, 1], 'do': [{'op': 'damage', 'amount': '1d6', 'type': 'em'}]})

    def test_scanner(self):
        self.assertEqual(self.it['tool_handheld_scanner']['battle_use'], {'ap': 0, 'per_turn': 1, 'target': 'foe', 'do': [{'op': 'status', 'status': 'scanned'}]})

    def test_medkit_uses(self):
        for g in (1, 2, 3):
            self.assertEqual(self.it[f'tool_medkit_{g}']['uses'], 5, g)

    def test_scan_block(self):
        for i in ('tool_shield_bag', 'acc_shield_arm_band', 'acc_port_cover_choker'):
            self.assertIn('scan_block', [x.get('stat') for x in self.it[i]['effects']], i)

    def test_scripts_have_meat_half(self):
        meat = {i for i, e in self.it.items() if i.startswith('it_script_') and (e.get('use') or {}).get('meat')}
        self.assertEqual(len(meat), 10)
        for i in meat:
            m = self.it[i]['use']['meat']
            self.assertEqual(m['tag_required'], 'quickhack', i)
            self.assertEqual(m['target'], 'foe', i)
            self.assertTrue(m['effects'], i)
            # 0km-FU2-net：只寫分層 { meat, net }：use 本身沒有 ap／target／effects／modes，內海那一半在 use.net
            u = self.it[i]['use']
            self.assertEqual(sorted(u), ['meat', 'net'], i)
            self.assertNotIn('modes', u['net'], i)
            self.assertTrue(u['net']['effects'] and u['net']['target'] and u['net']['ap'], i)

    def test_scripts_without_a_meat_half_are_the_battle_noop_ones(self):
        # 迴圈攝影機、誤報：同名快駭「戰鬥中沒有效果」，現實那一半沒有東西可做
        for i, e in self.it.items():
            if i.startswith('it_script_loop_camera') or i.startswith('it_script_false_alarm'):
                self.assertNotIn('meat', e.get('use') or {}, i)


class Entries(unittest.TestCase):
    def test_every_accessory_entry_exists_in_pack(self):
        it = items()
        self.assertEqual([i for i in accessories.ENTRIES if i not in it], [])

    def test_approximations_are_recorded(self):
        # 近似的寫法留在 gaps（class approx），不是默默改規格
        gaps = [g for i in ('acc_masterless_collar', 'acc_tokkou_armband', 'acc_guild_bronze_badge', 'acc_couture_garter_belt')
                for g in accessories.ENTRIES[i]['gaps']]
        self.assertTrue(any(g[0] == 'approx' for g in gaps))


if __name__ == '__main__':
    unittest.main()

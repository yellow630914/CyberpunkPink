"""0kn-D2：成人場景道具資料第二批（toys.py、accessories.py、items.py）＋使用者對 D1 的三個決定。
來源：dev/work/0kn-scene-items.md（J、N、O、Q、S 類與「使用者的決定」）；LEWD_SYSTEM 10.8（S5 的鍵）、10.7（掛載）；DECISIONS 2026-12-18 最後一條。
不變式 3926～3929（dev/invariants.md）：
  S5 的鍵只寫在對的道具上；鏡頭狀態、被回報、場後效果的資料格式；只靠鑰匙的鎖都有 lock_dc 15 與 comes_with；
  匯入器的 unresolved 不再記已經寫上的缺口，寫不出來的（狀態帶標籤、飾品被回報、成癮、刻印）還在並說明原因。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(IMPORT))
sys.path.insert(0, IMPORT)

import accessories  # noqa: E402
import toys  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
REPORTED = {'kind': 'condition', 'id': 'cd_reported', 'hours': 24}
LOCKS = {
    'it_toy_magnetic_cuffs': 'it_key_magnetic_cuffs', 'it_toy_chastity_lock_set': 'it_key_chastity_lock_set', 'it_toy_chastity_bra': 'it_key_chastity_bra',
    'it_toy_smart_chastity_belt': 'it_key_smart_chastity_belt', 'it_toy_paradise_lock': 'it_key_paradise_lock',
}
CAMERA = ['it_toy_lens', 'it_toy_panorama_lens', 'it_toy_ar_audience_glasses', 'it_toy_little_eye', 'it_toy_stream_light_ring', 'it_toy_microphone', 'it_toy_sensory_tape_patch', 'it_toy_private_stream']
QUEUE = ['it_toy_neural_stim_ring', 'it_toy_remote_toy', 'it_toy_hologram_blindfold', 'it_toy_stream_light_ring', 'it_toy_vtuber_mask', 'it_toy_tracker_collar', 'it_toy_truth_collar']


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def states(k):
    st = toys.ENTRIES[k]['scene'].get('state')
    return [st] if isinstance(st, dict) else list(st or [])


class TestToyTable(unittest.TestCase):
    def test_j_keys(self):
        e = toys.ENTRIES
        self.assertEqual(e['it_toy_anal_beads']['scene']['break_load'], '1d3')
        self.assertEqual(e['it_toy_tip_linked_massager']['scene']['watched_up'], 2)   # 1d3 → 1d6 是骰面階梯 3→4→6 兩級
        self.assertEqual(e['it_toy_overclock_massager']['scene']['misfire'], {'sides': 6, 'load': '2d6', 'first_only': True, 'repair': 100})
        for k in ('it_toy_anal_beads', 'it_toy_tip_linked_massager', 'it_toy_overclock_massager'):
            self.assertIn('link', e[k]['scene'], k)   # break_load、watched_up 要有連接
            self.assertEqual(e[k]['gaps'], [], k)
        # 只有這三件有這三個鍵
        for key, want in (('break_load', 1), ('watched_up', 1), ('misfire', 1)):
            self.assertEqual(sum(1 for v in e.values() if key in v['scene']), want, key)

    def test_thrusting_machine_keeps_positions_and_a_residual_gap(self):
        v = toys.ENTRIES['it_toy_thrusting_machine']
        self.assertEqual(v['scene']['positions'], ['pos_bound', 'pos_kneel', 'pos_from_behind'])
        self.assertNotIn('break_load', v['scene'])   # 表上沒寫斷開多受感載，不補
        self.assertEqual(len(v['gaps']), 1)

    def test_n_camera_states(self):
        got = sorted(k for k in toys.ENTRIES if any(s.get('camera') for s in states(k)))
        self.assertEqual(got, sorted(CAMERA))
        for k in CAMERA:
            cams = [s for s in states(k) if s.get('camera')]
            self.assertEqual(len(cams), 1, k)
            self.assertEqual(cams[0]['load_mult'], 0, k)
            self.assertNotIn('blocks', cams[0], k)
        self.assertEqual(states('it_toy_panorama_lens')[0]['per_round'], {'fit': 1, 'if': 'watched'})
        self.assertEqual(states('it_toy_stream_light_ring')[0]['after'], [{'kind': 'highlight'}, REPORTED])
        for k in CAMERA:
            if k != 'it_toy_stream_light_ring':
                self.assertNotIn('highlight', json.dumps(states(k)), k)

    def test_o_after_effects(self):
        self.assertEqual(states('it_toy_chewing_gum')[0]['after'], [{'kind': 'condition', 'id': 'cd_gum_tired'}])
        self.assertEqual(states('it_toy_chewing_gum')[0]['after_to'], 'by')
        self.assertEqual(states('it_toy_stupor_incense')[0]['after'], [{'kind': 'bridge', 'param': 'docility', 'amount': 10}])
        # 寫不了的：成癮（要有藥的資料）、刻印（表上沒有可套的東西）
        for k in ('it_toy_inhaled_sense_amp', 'it_toy_subdermal_brand'):
            self.assertFalse(any(s.get('after') for s in states(k)), k)
            self.assertTrue(toys.ENTRIES[k]['gaps'], k)

    def test_q_reported(self):
        got = sorted(k for k in toys.ENTRIES if any(REPORTED in (s.get('after') or []) for s in states(k)))
        self.assertEqual(got, sorted(QUEUE))
        for k in QUEUE:
            sts = [s for s in states(k) if REPORTED in (s.get('after') or [])]
            self.assertEqual(len(sts), 1, k)
            self.assertEqual(sts[0]['after_to'], 'by', k)
        # 原有的狀態沒洗掉
        self.assertEqual(states('it_toy_truth_collar')[0]['per_round'], {'goal': 5})
        self.assertEqual(states('it_toy_hologram_blindfold')[0]['id'], 'blind')

    def test_s_bell_gag_headphones(self):
        e = toys.ENTRIES
        self.assertTrue(e['it_toy_master_bell']['scene']['call_free'])
        self.assertEqual(e['it_toy_master_bell']['scene']['needs'], [toys.COLLAR_NEED])
        self.assertTrue(states('it_toy_smart_gag')[0]['no_talk'])
        self.assertEqual(e['it_toy_smart_gag']['gaps'], [])
        self.assertEqual(e['it_toy_group_cast_headphones']['scene'], e['it_toy_game_dice']['scene'])
        self.assertEqual(e['it_toy_group_cast_headphones']['scene']['effect'], {'circle_fit': 2})
        self.assertEqual(e['it_toy_group_cast_headphones']['gaps'], [])
        self.assertEqual(sum(1 for v in e.values() if 'call_free' in v['scene']), 1)

    def test_d1_decisions_locks(self):
        for lock, key in LOCKS.items():
            self.assertEqual(toys.ENTRIES[lock]['scene']['mount'], {'lock_dc': 15, 'key': key}, lock)
            self.assertEqual(toys.ENTRIES[lock]['comes_with'], [key], lock)
        self.assertEqual(toys.ENTRIES['it_toy_combination_lock']['scene']['mount'], {'lock_dc': 13})
        self.assertEqual(sorted(k for k, v in toys.ENTRIES.items() if 'comes_with' in v), sorted(LOCKS))
        # 只有 key 沒有 lock_dc 的鎖不再有
        for k, v in toys.ENTRIES.items():
            m = v['scene'].get('mount')
            if isinstance(m, dict) and 'key' in m:
                self.assertIn('lock_dc', m, k)
        # 智慧貞操帶的「定時」不再算缺口（交給 AI 敘事）
        self.assertFalse([g for g in toys.ENTRIES['it_toy_smart_chastity_belt']['gaps'] if '時間' in g[1]])

    def test_m_label_items_stay_gaps_with_reason(self):
        # 0km-AP：頭套、面罩、變身濾鏡的標籤寫上了（grants），沒有缺口；其餘沒有場景裡的條件讀它們的留著缺口與原因
        for k in ('it_toy_sensory_deprivation_hood', 'it_toy_vtuber_mask', 'it_toy_hologram_beastform'):
            self.assertEqual(toys.ENTRIES[k]['gaps'], [], k)
        for k in ('it_toy_costume_swap_pack', 'it_toy_hologram_wardrobe', 'it_toy_cosplay_print_out', 'it_toy_transform_bracelet',
                  'it_toy_shapeshift_skin', 'it_toy_stethoscope', 'it_toy_tentacle_gloves'):
            self.assertTrue(toys.ENTRIES[k]['gaps'], k)
            for _c, _t, why in toys.ENTRIES[k]['gaps']:
                self.assertTrue(why.strip(), k)

    def test_gaps_are_engine_gaps(self):
        for k, v in toys.ENTRIES.items():
            for cls, _t, _w in v['gaps']:
                self.assertEqual(cls, 'engine-gap', k)


class TestAccessoryTable(unittest.TestCase):
    def test_monitor_choker_heard_and_reported_gap(self):
        e = accessories.ENTRIES['acc_monitor_choker']
        self.assertEqual(e['scene_passive'], {'on': [{'at': 'heard', 'effect': {'fit': 2}}]})
        self.assertEqual(len(e['gaps']), 1)
        self.assertIn('被回報', e['gaps'][0][1])
        # 其他飾品的被回報寫不出來（飾品沒有場景狀態），留在 gaps
        for k in ('acc_hologram_ring', 'acc_translator_ear_clip'):
            self.assertIn('回報後門', ' '.join(g[1] + g[2] for g in accessories.ENTRIES[k]['gaps']), k)


class TestOutput(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = {i['id']: i for i in load('item.json')}
        cls.src = load('item.src.json')
        cls.unres = load('item.unresolved.json')['unresolved']
        with open(os.path.join(ROOT, 'engine/data/rules/condition_defs.json'), encoding='utf-8') as f:
            cls.conds = {c['id']: c for c in json.load(f)}

    def test_comes_with_written_and_resolves(self):
        withs = {i['id']: i['comes_with'] for i in self.items.values() if 'comes_with' in i}
        self.assertEqual(withs, {k: [v] for k, v in LOCKS.items()})
        for ids in withs.values():
            for w in ids:
                self.assertIn(w, self.items)
                self.assertNotIn('price', self.items[w])
                self.assertNotIn('comes_with', self.items[w])

    def test_scene_keys_in_pack(self):
        sc = lambda k: self.items[k]['scene']   # noqa: E731
        self.assertEqual(sc('it_toy_anal_beads')['break_load'], '1d3')
        self.assertEqual(sc('it_toy_master_bell')['call_free'], True)
        self.assertEqual(self.items['acc_monitor_choker']['scene_passive']['on'][0]['at'], 'heard')

    def test_after_condition_rows_exist(self):
        for i in self.items.values():
            st = i.get('scene', {}).get('state')
            for s in ([st] if isinstance(st, dict) else st or []):
                for a in s.get('after') or []:
                    if a['kind'] == 'condition':
                        self.assertIn(a['id'], self.conds, i['id'])

    def test_condition_rows(self):
        self.assertEqual(self.conds['cd_reported']['effects'], [{'stat': 'net_trace_start', 'amount': 5}])
        self.assertEqual(self.conds['cd_reported']['duration'], {'hours': 24})
        self.assertTrue(self.conds['cd_reported']['approx'])
        self.assertEqual(self.conds['cd_gum_tired']['duration'], {'until': 'next_morning'})
        self.assertEqual(len(self.conds), 73)

    def test_unresolved_no_longer_lists_written_gaps(self):
        ids = {u['id'] for u in self.unres}
        for k in ('it_toy_anal_beads', 'it_toy_tip_linked_massager', 'it_toy_overclock_massager', 'it_toy_lens', 'it_toy_smart_gag', 'it_toy_group_cast_headphones',
                  'it_toy_chewing_gum', 'it_toy_remote_toy', 'it_toy_hologram_blindfold'):
            self.assertNotIn(k, ids, k)
        # 寫不出來的還在
        for k in ('it_toy_inhaled_sense_amp', 'it_toy_subdermal_brand', 'it_toy_costume_swap_pack', 'it_toy_thrusting_machine', 'acc_hologram_ring'):
            self.assertIn(k, ids, k)

    def test_source_recorded(self):
        for k in ('it_toy_anal_beads', 'it_toy_lens', 'it_toy_chastity_lock_set'):
            self.assertIn('7.3', self.src[k]['scene_mechanics'])
        self.assertIn('7.2', self.src['acc_monitor_choker']['accessory_mechanics'])


if __name__ == '__main__':
    unittest.main()

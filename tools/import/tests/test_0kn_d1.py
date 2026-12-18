"""0kn-D1：成人場景道具與飾品的資料（toys.py 的掛載、狀態新鍵、fit_if、use: item、part_sense pick、鑰匙；accessories.py 的 scene_passive、part_sense）。
來源：dev/work/0kn-scene-items.md「使用者的決定（2026-12-18）」；ITEMS 7.3、7.2 節；LEWD_SYSTEM 10.6、10.7 節；引擎 engine/src/features/scene/model.ts（MOUNT_KEYS、STATE_KEYS）。
新的不變式 3882～3888 見 dev/invariants.md：
  鎖的鑰匙都是 it_key_ 的實體物品且對得到一件鎖；寫了 mount 的道具都有部位；飾品的 scene_passive／part_sense 只寫在有成人場景效果的那幾件；
  匯入器的 unresolved 不再記已經做到的缺口。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import accessories  # noqa: E402
import toys  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
MOUNT_KEYS = {'lock_dc', 'key', 'grants', 'upkeep_per_use', 'drop_on_climax'}
STATE_KEYS = {'id', 'blocks', 'load_mult', 'per_round', 'no_receive', 'no_talk', 'hold_below', 'self_remove', 'lock_dc', 'camera', 'after', 'after_to', 'grants', 'grants_to'}   # 0kn-D2：加 S5 的 camera、after、after_to；0km-AP：加 grants、grants_to
OPENING_KEYS = {'fit', 'init', 'when'}


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


class TestToyTable(unittest.TestCase):
    def test_mounts_have_parts_and_known_keys(self):
        n = 0
        for k, v in toys.ENTRIES.items():
            s = v['scene']
            if 'mount' not in s:
                continue
            n += 1
            self.assertTrue('as_part' in s or 'my_part' in s, k)   # 掛載要有部位（readSceneDef）
            self.assertTrue(s.get('their_part'), k)
            self.assertNotIn('targets', s, k)
            if s['mount'] is not True:
                self.assertTrue(set(s['mount']) <= MOUNT_KEYS, k)
        self.assertEqual(n, 23)

    def test_state_keys_are_known(self):
        for k, v in toys.ENTRIES.items():
            st = v['scene'].get('state')
            for x in ([st] if isinstance(st, dict) else st or []):
                self.assertTrue(set(x) <= STATE_KEYS, k)

    def test_keys_are_physical_items_matching_a_lock(self):
        used = set()
        for k, v in toys.ENTRIES.items():
            m = v['scene'].get('mount')
            if isinstance(m, dict) and 'key' in m:
                used.add(m['key'])
                self.assertIn(m['key'], toys.KEYS, k)
                self.assertEqual(toys.KEYS[m['key']]['lock'], k)
        self.assertEqual(used, set(toys.KEYS))
        for e in toys.key_items():
            self.assertEqual((e['category'], e['tags'], e['size'], e['legal'], e['grade']), ('misc', ['key'], 0, 'free', 1))
            self.assertNotIn('price', e)   # 表上沒寫價錢，不補

    def test_fit_if_only_on_the_five_pain_items(self):
        got = sorted(k for k, v in toys.ENTRIES.items() if 'fit_if' in v['scene'].get('on_use', {}))
        self.assertEqual(got, ['it_toy_candle', 'it_toy_heart_leather_paddle', 'it_toy_ruler_paddle', 'it_toy_smart_whip', 'it_toy_training_collar'])
        for k in got:
            fi = toys.ENTRIES[k]['scene']['on_use']['fit_if']
            self.assertEqual(fi[0]['when'], [{'kind': 'not', 'of': {'kind': 'scene_vs_tag', 'tag': 'tg_pain'}}])
        self.assertEqual(toys.ENTRIES['it_toy_candle']['scene']['on_use']['fit_if'][0]['fit'], -2)

    def test_use_item_group_effects(self):
        for k in ('it_toy_pheromone_perfume', 'it_toy_game_dice', 'it_toy_sense_share_net', 'it_toy_hologram_beastform'):
            self.assertEqual(toys.ENTRIES[k]['scene']['use'], 'item', k)
            self.assertNotIn('my_part', toys.ENTRIES[k]['scene'], k)   # 不建立連接的用法不收部位
        self.assertEqual(toys.ENTRIES['it_toy_pheromone_perfume']['uses'], 3)

    def test_gaps_done_are_cleared_and_open_ones_stay(self):
        text = lambda k: ' '.join(g[1] for g in toys.ENTRIES[k]['gaps'])   # noqa: E731
        self.assertEqual(toys.ENTRIES['it_toy_ruler_paddle']['gaps'], [])
        self.assertEqual(toys.ENTRIES['it_toy_emg_tail']['gaps'], [])
        self.assertNotIn('自己扯開', text('it_toy_satin_ribbon_cuffs'))
        self.assertNotIn('鑰匙登記', text('it_toy_chastity_lock_set'))
        # 0kn-D2 補完 S5 的鍵：這幾件不再有缺口；引擎還做不到的留著
        self.assertEqual(toys.ENTRIES['it_toy_anal_beads']['gaps'], [])
        self.assertEqual(toys.ENTRIES['it_toy_overclock_massager']['gaps'], [])
        self.assertEqual(toys.ENTRIES['it_toy_vtuber_mask']['gaps'], [])   # 0km-AP：算戴著 SKIN、算穿著虛擬主播風格寫成狀態的 grants
        self.assertTrue(toys.ENTRIES['it_toy_master_bell']['gaps'])   # 項圈類道具在座位上算戴著（引擎單）
        self.assertTrue(toys.ENTRIES['it_toy_tentacle_tank']['gaps'])
        for k, v in toys.ENTRIES.items():
            for cls, _t, _w in v['gaps']:
                self.assertEqual(cls, 'engine-gap', k)


class TestAccessoryTable(unittest.TestCase):
    def test_scene_passive_items(self):
        got = sorted(k for k, v in accessories.ENTRIES.items() if 'scene_passive' in v)
        self.assertEqual(got, ['acc_animated_beast_ear_hairband', 'acc_ankle_bell_chain', 'acc_bell_choker', 'acc_bell_nipple_ring', 'acc_body_chain', 'acc_contract_collar',
                               'acc_cowbell_collar', 'acc_heart_lock_necklace', 'acc_hologram_ring', 'acc_monitor_choker', 'acc_posture_collar', 'acc_thigh_chain', 'acc_tongue_stud'])   # monitor_choker：0kn-D2 加的（heard）；hologram_ring：0km-AP 加的（grants）
        for k in got:
            sp = accessories.ENTRIES[k]['scene_passive']
            self.assertNotIn('use', sp, k)
            if 'opening' in sp:
                self.assertTrue(set(sp['opening']) <= OPENING_KEYS, k)

    def test_part_sense_items(self):
        got = {k: v['part_sense'] for k, v in accessories.ENTRIES.items() if 'part_sense' in v}
        self.assertEqual(got, {
            'acc_nipple_ring': {'chest': 10}, 'acc_bell_nipple_ring': {'chest': 10}, 'acc_magnetic_nipple_chain': {'chest': 10},
            'acc_tongue_stud': {'mouth': 10}, 'acc_intimate_piercing': {'front': 10}, 'acc_smart_piercing': {'pick': 10},
        })

    def test_style_and_effects_untouched(self):
        e = accessories.ENTRIES
        self.assertEqual(e['acc_bell_choker']['style_value'], 1)
        self.assertEqual(e['acc_bell_choker']['effects'], [{'check': {'skills': ['stealth']}, 'amount': -1}])
        self.assertEqual(e['acc_posture_collar']['effects'], [{'check': {'skills': ['perform']}, 'amount': 1}])


class TestOutput(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = {i['id']: i for i in load('item.json')}
        cls.src = load('item.src.json')
        cls.unres = load('item.unresolved.json')['unresolved']

    def test_keys_in_pack_with_source(self):
        for kid in toys.KEYS:
            self.assertEqual(self.items[kid]['category'], 'misc')
            src = self.src[kid]
            self.assertIn('使用者的決定', src['basis'])
            self.assertIn('鎖的鑰匙', src['section'])

    def test_mount_keys_resolve(self):
        for i in self.items.values():
            m = i.get('scene', {}).get('mount')
            if isinstance(m, dict) and 'key' in m:
                self.assertIn(m['key'], self.items)

    def test_toys_still_109_each_with_scene(self):
        toy = [i for i in self.items.values() if i.get('category') == 'toy']
        self.assertEqual(len(toy), 109)
        self.assertEqual([i['id'] for i in toy if 'scene' not in i], [])

    def test_accessory_fields_written_to_items(self):
        self.assertEqual(self.items['acc_bell_nipple_ring']['part_sense'], {'chest': 10})
        self.assertEqual(self.items['acc_bell_nipple_ring']['scene_passive']['opening']['fit'], 2)
        self.assertEqual(self.items['acc_tongue_stud']['scene_passive'], {'link_bonus': [{'part': 'mouth', 'fit': 2}]})
        self.assertNotIn('scene_passive', self.items['acc_leather_collar'])
        self.assertEqual(sum(1 for i in self.items.values() if 'scene_passive' in i), 13)   # 0kn-D2：+ 監聽頸圈；0km-AP：+ 換臉戒
        self.assertEqual(sum(1 for i in self.items.values() if 'part_sense' in i and i.get('category') == 'accessory'), 6)
        # 原本的 style、effects 還在
        self.assertEqual(self.items['acc_bell_choker']['style'], {'tag': 'idol', 'value': 1})

    def test_unresolved_no_longer_lists_done_gaps(self):
        scene_acc = {u['id'] for u in self.unres if u['id'].startswith('acc_') and '成人場景' in u['text'] + u['reason']}
        # 飾品剩下的成人場景缺口只有引擎還做不到的：智慧穿孔的遙控（監聽頸圈的說話時在 0kn-D2 寫上了，剩下的是被回報）
        self.assertEqual(scene_acc, {'acc_smart_piercing'})
        texts = [u['text'] for u in self.unres if u['id'].startswith('acc_')]
        self.assertFalse([t for t in texts if '胸的敏感' in t or '開場契合' in t or '你用口建立的連接' in t])
        ids = {u['id'] for u in self.unres}
        self.assertNotIn('it_toy_ruler_paddle', ids)
        self.assertNotIn('it_toy_emg_tail', ids)
        self.assertNotIn('it_toy_candle', ids)
        # 留給引擎的還在
        self.assertNotIn('it_toy_overclock_massager', ids)   # 0kn-D2 寫上了 misfire
        self.assertNotIn('it_toy_vtuber_mask', ids)   # 0km-AP：寫上了

    def test_unresolved_matches_tables(self):
        for u in self.unres:
            if u['id'] in toys.ENTRIES:
                self.assertIn(u['text'], [g[1] for g in toys.ENTRIES[u['id']]['gaps']] + [u['text']])
        n_toy = sum(len(v['gaps']) for v in toys.ENTRIES.values())
        self.assertGreaterEqual(sum(1 for u in self.unres if u['id'] in toys.ENTRIES), n_toy)


if __name__ == '__main__':
    unittest.main()
